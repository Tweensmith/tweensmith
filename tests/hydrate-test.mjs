// Copied by scripts/public-tree.mjs from the kit's server-render research, made portable (paths and exit code).
// Hydration test of every web component. Reads the project, writes nothing into it.
// One short-lived process: a Vite instance in middleware mode behind a local HTTP server on a free port (its own
// cache folder, no file watcher) renders each component on the server, serves that markup, and a headless Chrome
// hydrates it with the same props. What React reports while hydrating is the result.
// usage: [SERVER_TZ=Pacific/Kiritimati] node hydrate-test.mjs <out.json> [slug ...]
if (process.env.SERVER_TZ) process.env.TZ = process.env.SERVER_TZ;   // before any Date is made
import { createRequire } from "node:module";
import { createServer as createHttp } from "node:http";
import { readdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
const ROOT = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const TMP = (await import("node:os")).tmpdir();
const { mkdtempSync, rmSync } = await import("node:fs");
const SCRATCH = mkdtempSync(TMP + "/tweensmith-hydrate-");
process.on("exit", () => rmSync(SCRATCH, { recursive: true, force: true }));
const require = createRequire(ROOT + "/package.json");
const { createServer } = await import("vite");
const reactPlugin = (await import("@vitejs/plugin-react")).default;
const React = require("react");
const { renderToString } = require("react-dom/server");
const [out, ...only] = ((a) => (a[0]?.endsWith(".json") ? a : [TMP + "/tweensmith-hydrate-report.json", ...a]))(process.argv.slice(2));

const HYDRATE = `
import React from "react";
import { hydrateRoot } from "react-dom/client";
import { Theme } from "/components/_shared/theme.jsx";
const { slug, exp, props, sample } = window.__SSR;
window.__err = [];
const oe = console.error;
console.error = (...a) => { let s = String(a[0] ?? ""); let i = 1; s = s.replace(/%s/g, () => String(a[i++] ?? "")); window.__err.push(s.slice(0, 9000)); oe(...a); };
try {
  const mod = await import(/* @vite-ignore */ "/components/" + slug + "/index.jsx");
  // the sample file, where there is one, on both sides: the server drew the sample, so the browser must hold it too
  if (sample) await import(/* @vite-ignore */ "/components/" + slug + "/demo.jsx");
  hydrateRoot(document.getElementById("root"), React.createElement(Theme, { preset: "tweensmith", mode: "dark" }, React.createElement(mod[exp], props)), { onRecoverableError: (e) => window.__err.push("recoverable: " + String(e?.message ?? e).slice(0, 400)) });
} catch (e) { window.__err.push("threw: " + String(e?.stack ?? e).slice(0, 400)); }
await new Promise((r) => setTimeout(r, 900));
window.__hydrated = true;
`;
const vite = await createServer({
  root: ROOT, configFile: false, appType: "custom", logLevel: "silent", cacheDir: SCRATCH + "/.vite-client",
  plugins: [reactPlugin({ include: /\.(jsx|tsx|js|ts)$/ }), { name: "hydrate-entry", resolveId: (id) => (id === "/__hydrate.js" ? "\0hydrate" : null), load: (id) => (id === "\0hydrate" ? HYDRATE : null) }],
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { include: ["@base-ui/react/autocomplete","@base-ui/react/combobox","@base-ui/react/direction-provider","@base-ui/react/select","@base-ui/react/tooltip","motion/react","react","react-dom","react-dom/client","react/jsx-dev-runtime"] },
});
const { Theme } = await vite.ssrLoadModule("/components/_shared/theme.jsx");
const pages = new Map();   // slug -> { html, error }
const http = createHttp(async (req, res) => {
  const m = req.url.match(/^\/h\/([a-z0-9-]+)$/);
  if (!m) return vite.middlewares(req, res, () => { res.statusCode = 404; res.end("not found"); });
  const p = pages.get(m[1]);
  const html = await vite.transformIndexHtml(req.url, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#0b0b0d"><div id="root">${p.html}</div><script>window.__SSR=${JSON.stringify(p.ssr).replace(/</g, "\\u003c")}</script><script type="module" src="/__hydrate.js"></script></body></html>`);
  res.setHeader("content-type", "text/html"); res.end(html);
});
await new Promise((r) => http.listen(0, "127.0.0.1", r));
const port = http.address().port;
process.env.TWEENSMITH_URL = `http://127.0.0.1:${port}`;
const { launch } = await import(ROOT + "/scripts/cdp.mjs");

const slugs = (only.length ? only : readdirSync(ROOT + "/components").filter((d) => !d.startsWith("_") && existsSync(`${ROOT}/components/${d}/meta.json`))).sort();
const results = [];
const page = await launch({ width: 1280, height: 900 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const slug of slugs) {
  const meta = JSON.parse(readFileSync(`${ROOT}/components/${slug}/meta.json`, "utf8"));
  if (meta.platform && meta.platform !== "web") continue;
  const r = { slug };
  try {
    const mod = await vite.ssrLoadModule(`/components/${slug}/index.jsx`);
    // a component's sample can be a file of its own (demo.jsx): loading it hands the sample to the component, as the
    // gallery and the docs do, so what is hydrated is the sample and not an empty component
    const sample = existsSync(`${ROOT}/components/${slug}/demo.jsx`);
    if (sample) { await vite.ssrLoadModule(`/components/${slug}/demo.jsx`); r.sample = true; }
    const props = { ...Object.fromEntries((meta.controls ?? []).map((c) => [c.key, c.default])), ...(meta.demoProps ?? {}) };
    const oe = console.error; console.error = () => {};
    let html; try { html = renderToString(React.createElement(Theme, { preset: "tweensmith", mode: "dark" }, React.createElement(mod[meta.export], process.env.SELFTEST ? { ...props, label: "server only", children: "server only" } : props))); } finally { console.error = oe; }
    pages.set(slug, { html, ssr: { slug, exp: meta.export, props, sample } });
    await page.goto(`h/${slug}`, 300);
    for (let i = 0; i < 40 && !(await page.evaluate("window.__hydrated === true")); i++) await wait(250);
    r.hydrated = await page.evaluate("window.__hydrated === true");
    if (!r.hydrated) r.debug = { url: await page.evaluate("location.href"), root: await page.evaluate("document.getElementById('root')?.innerHTML.length ?? -1"), errs: page.errors().slice(-3).map((e) => JSON.stringify(e.params).slice(0, 400)) };
    r.errors = JSON.parse(await page.evaluate("JSON.stringify([...new Set(window.__err || [])].slice(0, 8))"));
  } catch (e) { r.fail = String(e?.stack ?? e).slice(0, 300); }
  results.push(r);
}
await page.close();
await vite.close();
http.close();
writeFileSync(out, JSON.stringify(results, null, 1));
const bad = results.filter((r) => r.fail || !r.hydrated || r.errors?.length);
console.log(`${results.length} components hydrated; ${results.length - bad.length} with nothing reported, ${bad.length} with something`);
if (results.some((r) => r.sample)) console.log(`${results.filter((r) => r.sample).length} hydrated with the sample from their demo.jsx`);
for (const r of bad) {
  if (r.fail) console.log(`FAIL ${r.slug}: ${r.fail}`);
  else if (!r.hydrated) console.log(`STUCK ${r.slug} ${JSON.stringify(r.debug)}`);
  for (const e of r.errors ?? []) console.log(`${r.slug}: ${e.replace(/\s+/g, " ").slice(0, 330)}`);
}
process.exit(bad.length ? 1 : 0);
