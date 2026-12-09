// Copied by scripts/public-tree.mjs from the kit's server-render research, made portable (paths and exit code).
// Server-rendering test of every web component. Reads the project, writes nothing into it.
// Each component is loaded through Vite's server-side module loader (no port, no watcher, its own cache folder)
// and rendered with react-dom/server inside <Theme>, three ways: with no props, with the gallery's defaults
// (control defaults + demoProps), and the gallery's defaults a second time to see whether the markup is stable.
// usage: node ssr-test.mjs <out.json> [slug ...]
import { createRequire } from "node:module";
import { readdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
const ROOT = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const TMP = (await import("node:os")).tmpdir();
const { mkdtempSync, rmSync } = await import("node:fs");
const SCRATCH = mkdtempSync(TMP + "/tweensmith-ssr-");
process.on("exit", () => rmSync(SCRATCH, { recursive: true, force: true }));
const require = createRequire(ROOT + "/package.json");
const { createServer } = await import("vite");
const reactPlugin = (await import("@vitejs/plugin-react")).default;
const React = require("react");
const { renderToString } = require("react-dom/server");

const [out, ...only] = ((a) => (a[0]?.endsWith(".json") ? a : [TMP + "/tweensmith-ssr-report.json", ...a]))(process.argv.slice(2));
const vite = await createServer({
  root: ROOT, configFile: false, appType: "custom", logLevel: "silent", cacheDir: SCRATCH + "/.vite",
  plugins: [reactPlugin({ include: /\.(jsx|tsx|js|ts)$/ })],
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

const slugs = (only.length ? only : readdirSync(ROOT + "/components").filter((d) => !d.startsWith("_") && existsSync(`${ROOT}/components/${d}/meta.json`))).sort();
const { Theme } = await vite.ssrLoadModule("/components/_shared/theme.jsx");
const results = [];
// a browser global touched during render shows up as a ReferenceError; record which one
const short = (e) => String(e?.stack || e).split("\n").slice(0, 4).map((l) => l.trim().replace(ROOT, "")).join(" | ").slice(0, 420);

for (const slug of slugs) {
  const meta = JSON.parse(readFileSync(`${ROOT}/components/${slug}/meta.json`, "utf8"));
  if (meta.platform && meta.platform !== "web") continue;
  const r = { slug, export: meta.export };
  let mod;
  try { mod = await vite.ssrLoadModule(`/components/${slug}/index.jsx`); }
  catch (e) { r.importError = short(e); results.push(r); continue; }
  const C = mod[meta.export];
  if (!C) { r.importError = "no export " + meta.export; results.push(r); continue; }
  // a component's sample can be a file of its own (demo.jsx): loading it hands the sample to the component, as the
  // gallery and the docs do, so the render with the gallery's defaults draws the sample and not an empty component
  if (existsSync(`${ROOT}/components/${slug}/demo.jsx`)) {
    try { await vite.ssrLoadModule(`/components/${slug}/demo.jsx`); r.sample = true; }
    catch (e) { r.importError = "demo.jsx: " + short(e); results.push(r); continue; }
  }
  const defaults = { ...Object.fromEntries((meta.controls ?? []).map((c) => [c.key, c.default])), ...(meta.demoProps ?? {}) };
  const render = (props) => {
    const logs = [];
    const oe = console.error, ow = console.warn;
    console.error = (...a) => logs.push("error: " + a.map(String).join(" ").slice(0, 260));
    console.warn = (...a) => logs.push("warn: " + a.map(String).join(" ").slice(0, 260));
    try { return { html: renderToString(React.createElement(Theme, { preset: "tweensmith", mode: "dark" }, React.createElement(C, props))), logs }; }
    catch (e) { return { error: short(e), logs }; }
    finally { console.error = oe; console.warn = ow; }
  };
  const a = render({});
  const b = render(defaults);
  const c = render(defaults);
  r.noProps = a.error ? { error: a.error } : { chars: a.html.length };
  r.demo = b.error ? { error: b.error } : { chars: b.html.length, text: b.html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length };
  r.logs = [...new Set([...a.logs, ...b.logs])].slice(0, 6);
  if (!b.error && !c.error && b.html !== c.html) {
    let i = 0; while (i < b.html.length && b.html[i] === c.html[i]) i++;
    r.unstable = { at: i, first: b.html.slice(Math.max(0, i - 70), i + 70), second: c.html.slice(Math.max(0, i - 70), i + 70) };
  }
  r.hasStyleTag = !b.error && /<style/.test(b.html);
  results.push(r);
}
await vite.close();
writeFileSync(out, JSON.stringify(results, null, 1));
const bad = (r) => r.importError || r.noProps?.error || r.demo?.error;
console.log(`${results.length} components: ${results.filter((r) => r.importError).length} fail to import, ${results.filter((r) => !r.importError && r.noProps?.error).length} crash with no props, ${results.filter((r) => !r.importError && r.demo?.error).length} crash with the gallery defaults, ${results.filter((r) => r.unstable).length} render differently the second time, ${results.filter((r) => r.logs?.length).length} log a warning, ${results.filter((r) => !bad(r)).length} render clean of crashes`);
if (results.some((r) => r.sample)) console.log(`${results.filter((r) => r.sample).length} drawn with the sample from their demo.jsx`);
for (const r of results) {
  if (r.importError) console.log(`IMPORT ${r.slug}: ${r.importError}`);
  if (r.noProps?.error) console.log(`NOPROPS ${r.slug}: ${r.noProps.error}`);
  if (r.demo?.error) console.log(`DEMO ${r.slug}: ${r.demo.error}`);
  if (r.unstable) console.log(`UNSTABLE ${r.slug} at ${r.unstable.at}: «${r.unstable.first}» vs «${r.unstable.second}»`);
  for (const l of r.logs ?? []) console.log(`LOG ${r.slug}: ${l}`);
}
process.exit(results.some((r) => bad(r) || r.unstable || r.logs?.length) ? 1 : 0);
