// node scripts/build-runtime.mjs --out=<dir> [--pack]
// Builds the shared runtime package from components/_shared into <dir> (outside the kit): each file compiled from
// JSX to plain ES modules, its declarations from types/runtime beside it, an index that re-exports the public
// part, and a package.json made from packages/runtime/package.json with the name from release.config.json, the
// exports map (one subpath per shared file) and the licence. --pack also runs `npm pack` there (a local tarball;
// nothing is published). It stops when a file under types/ is not what gen-types.mjs would write now (checked, never
// regenerated): a package never carries declarations older than its source.
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import { join, dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { sharedReach } from "./shared-reach.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const OUT = args.find((a) => a.startsWith("--out="))?.slice(6);
if (!OUT) { console.log("usage: node scripts/build-runtime.mjs --out=<dir outside the kit> [--pack]"); process.exit(2); }
const out = resolve(OUT);
if ((out + sep).startsWith(ROOT + sep)) { console.log(`✗ --out must be outside ${ROOT}`); process.exit(2); }
const read = (p) => readFileSync(p, "utf8");
const CFG = JSON.parse(read(join(ROOT, "release.config.json")));
const fill = (t) => t.replace(/\{\{([A-Z_]+)\}\}/g, (all, k) => ({ RUNTIME_PACKAGE: CFG.runtimePackage, LICENSE_HOLDER: CFG.licenseHolder, LICENSE_YEAR: CFG.licenseYear }[k] ?? all));

// the declarations are current, before anything is written
const types = spawnSync(process.execPath, [join(ROOT, "scripts", "gen-types.mjs"), "--check"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
if (types.status !== 0) {
  const lines = `${types.stdout ?? ""}\n${types.stderr ?? ""}`.split("\n").map((l) => l.trim()).filter(Boolean);
  const named = lines.filter((l) => l.startsWith("✗"));
  for (const l of named.length ? named : [`✗ ${lines.pop() ?? `gen-types.mjs --check stopped (${types.status ?? types.signal})`}`]) console.log(l);
  console.log("no package was built: the types are not current (node scripts/gen-types.mjs)");
  process.exit(1);
}
const { transformWithEsbuild } = await import("vite");

const SHARED = join(ROOT, "components", "_shared");
const TYPES = join(ROOT, "types", "runtime");
// only the shared files the free components reach (scripts/shared-reach.mjs): one only Pro uses stays out
const files = sharedReach(ROOT).filter((f) => /\.jsx?$/.test(f));
const name = (f) => f.replace(/\.jsx?$/, "");
const PUBLIC = ["theme", "themes", "icons", "media"];

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "dist"), { recursive: true });
const errors = [];
for (const f of files) {
  const src = read(join(SHARED, f)).replace(/(from\s+["']\.\/[\w-]+)\.jsx(["'])/g, "$1.js$2");
  const { code } = await transformWithEsbuild(src, f, { loader: f.endsWith(".jsx") ? "jsx" : "js", jsx: "automatic", format: "esm", target: "es2020", sourcemap: false });
  if (/\.jsx["']/.test(code)) errors.push(`${f}: an import of a .jsx file is left`);
  writeFileSync(join(out, "dist", `${name(f)}.js`), code);
  const d = join(TYPES, `${name(f)}.d.ts`);
  if (!existsSync(d)) errors.push(`${f}: no types/runtime/${name(f)}.d.ts (run node scripts/gen-types.mjs)`);
  else copyFileSync(d, join(out, "dist", `${name(f)}.d.ts`));
}
writeFileSync(join(out, "dist", "index.js"), PUBLIC.map((n) => `export * from "./${n}.js";`).join("\n") + "\n");
copyFileSync(join(TYPES, "index.d.ts"), join(out, "dist", "index.d.ts"));

const tpl = JSON.parse(read(join(ROOT, "packages", "runtime", "package.json")));
if (tpl.name !== CFG.runtimePackage) errors.push(`packages/runtime/package.json name "${tpl.name}" differs from release.config.json runtimePackage "${CFG.runtimePackage}"`);
const exportsMap = { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } };
for (const f of files) exportsMap[`./${name(f)}`] = { types: `./dist/${name(f)}.d.ts`, default: `./dist/${name(f)}.js` };
exportsMap["./package.json"] = "./package.json";
const pkg = {
  ...tpl,
  name: CFG.runtimePackage,
  repository: { type: "git", url: CFG.repositoryUrl, directory: "packages/runtime" },
  homepage: CFG.homepage,
  main: "./dist/index.js",
  types: "./dist/index.d.ts",
  exports: exportsMap,
  files: ["dist", "README.md", "LICENSE"],
};
writeFileSync(join(out, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
writeFileSync(join(out, "README.md"), fill(read(join(ROOT, "packages", "runtime", "README.md"))));
writeFileSync(join(out, "LICENSE"), fill(read(join(ROOT, "LICENSE"))));

// every bare import in the built files is a peer or a dependency
const allowed = new Set([...Object.keys(tpl.peerDependencies ?? {}), ...Object.keys(tpl.dependencies ?? {})]);
for (const f of readdirSync(join(out, "dist")).filter((f) => f.endsWith(".js"))) {
  for (const [, s] of read(join(out, "dist", f)).matchAll(/(?:^|\s)(?:import|export)\s[^;]*?from\s*["']([^"'.][^"']*)["']/gm)) {
    const p = s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0];
    if (!allowed.has(p)) errors.push(`dist/${f} imports "${s}", which is not a peer or dependency of the package`);
  }
}
if (errors.length) { for (const e of errors) console.log(`✗ ${e}`); process.exit(1); }
if (CFG.runtimePackage.includes("placeholder")) console.log(`! the package name is still the placeholder ${CFG.runtimePackage} (release.config.json)`);
console.log(`${files.length} files built · ${Object.keys(exportsMap).length - 1} entry points · ${out}`);
if (args.includes("--pack")) {
  const tgz = execFileSync("npm", ["pack", "--silent"], { cwd: out, encoding: "utf8" }).trim().split("\n").pop();
  console.log(`packed ${join(out, tgz)}`);
}
