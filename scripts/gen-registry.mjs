// node scripts/gen-registry.mjs [--check] [--build=<dir>]
// The component registry: one item per free web component, in the registry format the common "add a component"
// command-line tools read (an index, registry.json, and one JSON file per item with its files inlined).
//
//   (no flag)      writes registry/registry.json: the index, with each item's files, dependencies and the items it
//                  needs. Committed, so a change to a component's imports shows up in review.
//   --check        writes nothing; fails if registry/registry.json is out of date.
//   --build=<dir>  writes <dir>/registry.json and <dir>/<slug>.json, each item with its files' content, ready to be
//                  served from release.config.json "registryUrl" (an item is fetched as <registryUrl>/<slug>.json).
//
// What an item is, read from meta.json and from the component's imports (not from prose):
//   files                 the component's source, installed as <installDir>/<slug>/index.jsx, and its generated
//                         declarations (types/components/<slug>.d.ts) beside it as index.d.ts
//   dependencies          npm packages: the shared runtime package when the component imports components/_shared,
//                         plus every other package it imports (react and react-dom are the app's own)
//   registryDependencies  the other components it imports, as item URLs; they install beside it, so the relative
//                         import between them keeps working unchanged
// In the built files, imports of ../_shared/<file> become imports of "<runtimePackage>/<file>".
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const CHECK = args.includes("--check");
const BUILD = args.find((a) => a.startsWith("--build="))?.slice(8);
const read = (p) => readFileSync(p, "utf8");
const CFG = JSON.parse(read(join(ROOT, "release.config.json")));
const kitPkg = JSON.parse(read(join(ROOT, "package.json")));
const runtimePkg = JSON.parse(read(join(ROOT, "packages", "runtime", "package.json")));
const versions = { ...kitPkg.devDependencies, ...kitPkg.dependencies };
const APP_OWN = new Set(["react", "react-dom"]);
const pkgOf = (s) => (s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0]);
const specifiersOf = (src) => [...src.matchAll(/^\s*(?:import|export)\s[^;]*?\sfrom\s+["']([^"']+)["']/gm), ...src.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((x) => x[1]);
const itemUrl = (slug) => `${CFG.registryUrl.replace(/\/$/, "")}/${slug}.json`;
const firstSentence = (s) => (s ?? "").replace(/\s+/g, " ").match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s ?? "";

const metas = readdirSync(join(ROOT, "components"))
  .filter((d) => !d.startsWith("_") && !d.startsWith(".") && existsSync(join(ROOT, "components", d, "meta.json")))
  .map((d) => JSON.parse(read(join(ROOT, "components", d, "meta.json"))));
const tierOf = new Map(metas.map((m) => [m.slug, m.tier]));
const free = metas.filter((m) => m.tier === "free" && m.platform !== "native").sort((a, b) => a.slug.localeCompare(b.slug));

const SAMPLE = "demo.jsx";   // a component's sample, for the gallery and the docs: never in an item, and nor is what only it imports
const errors = [];
const items = [];
for (const m of free) {
  const dir = join(ROOT, "components", m.slug);
  const sources = readdirSync(dir).filter((f) => /\.(jsx?|tsx?)$/.test(f) && !f.endsWith(".d.ts") && f !== SAMPLE).sort();   // index.d.ts sits beside the code in the public repository; the item takes it from types/
  if (!sources.includes("index.jsx")) { errors.push(`${m.slug}: no index.jsx`); continue; }
  const deps = new Set(), needs = new Set();
  let usesRuntime = false;
  for (const f of sources) {
    for (const s of specifiersOf(read(join(dir, f)))) {
      if (s.startsWith("../_shared/")) usesRuntime = true;
      else if (s.startsWith("../")) {
        const other = s.split("/")[1];
        if (tierOf.get(other) !== "free") errors.push(`${m.slug}/${f} imports ${other}, which is ${tierOf.get(other) ?? "not a component"}: a registry item can only need free items`);
        else needs.add(other);
      } else if (/^\.\/demo(\.jsx)?$/.test(s)) errors.push(`${m.slug}/${f} imports ${SAMPLE}, which an item leaves out`);
      else if (s.startsWith("./")) continue;
      else if (!s.startsWith("node:")) { const p = pkgOf(s); if (!APP_OWN.has(p)) deps.add(p); }
    }
  }
  // meta.json "dependencies" must agree with the imports (the checker holds the same rule for the kit)
  const listed = new Set(m.dependencies ?? []);
  for (const p of deps) if (p !== "motion" && !listed.has(p)) errors.push(`${m.slug}: imports "${p}" but meta.json "dependencies" does not list it`);
  for (const p of listed) if (!deps.has(p)) errors.push(`${m.slug}: meta.json lists "${p}" but no file imports it`);
  const dependencies = [...(usesRuntime ? [`${CFG.runtimePackage}@^${runtimePkg.version}`] : []), ...[...deps].sort().map((p) => {
    if (!versions[p]) errors.push(`${m.slug}: imports "${p}", which the kit's package.json does not list`);
    return versions[p] ? `${p}@${versions[p]}` : p;
  })];
  if (!existsSync(join(ROOT, "types", "components", `${m.slug}.d.ts`))) errors.push(`${m.slug}: no types/components/${m.slug}.d.ts (run node scripts/gen-types.mjs)`);
  items.push({
    name: m.slug,
    type: "registry:component",
    title: m.name,
    description: firstSentence(m.description),
    dependencies,
    registryDependencies: [...needs].sort().map(itemUrl),
    files: [
      ...sources.map((f) => ({ path: `components/${m.slug}/${f}`, type: "registry:component", target: `${CFG.installDir}/${m.slug}/${f}` })),
      { path: `types/components/${m.slug}.d.ts`, type: "registry:component", target: `${CFG.installDir}/${m.slug}/index.d.ts` },
    ],
    categories: [m.category],
    meta: { tier: m.tier, export: m.export, ...(m.kind ? { kind: m.kind } : {}), ...(m.subcategory ? { subcategory: m.subcategory } : {}), ...(m.added ? { added: m.added } : {}) },
  });
}
if (errors.length) { for (const e of errors) console.log(`✗ ${e}`); process.exit(1); }

const index = { name: CFG.registryName, homepage: CFG.homepage, items };
const indexText = JSON.stringify(index, null, 2) + "\n";
const indexPath = join(ROOT, "registry", "registry.json");
const current = existsSync(indexPath) ? read(indexPath) : null;

if (CHECK) {
  const ok = current === indexText;
  console.log(`${items.length} items · registry/registry.json ${ok ? "up to date" : "out of date: run node scripts/gen-registry.mjs"}`);
  process.exit(ok ? 0 : 1);
}
if (current !== indexText) { mkdirSync(dirname(indexPath), { recursive: true }); writeFileSync(indexPath, indexText); }
console.log(`${items.length} items · registry/registry.json ${current === indexText ? "unchanged" : "written"}`);

if (BUILD) {
  const out = resolve(BUILD);
  mkdirSync(out, { recursive: true });
  const rewrite = (text) => text.replace(/(from\s+["'])\.\.\/_shared\/([\w-]+)\.jsx?(["'])/g, `$1${CFG.runtimePackage}/$2$3`);
  for (const it of items) {
    const files = it.files.map((f) => {
      const content = read(join(ROOT, f.path));
      return { path: f.path, type: f.type, target: f.target, content: f.path.endsWith(".d.ts") ? content : rewrite(content) };
    });
    for (const f of files) if (/\.\.\/_shared\//.test(f.content)) { console.log(`✗ ${it.name}: ${f.path} still imports ../_shared after the rewrite`); process.exit(1); }
    writeFileSync(join(out, `${it.name}.json`), JSON.stringify({ ...it, files }, null, 2) + "\n");
  }
  writeFileSync(join(out, "registry.json"), indexText);
  console.log(`built ${items.length} items into ${out}`);
}
