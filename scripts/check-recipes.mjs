// node scripts/check-recipes.mjs [slug ...] — checks every screen recipe against the components it names:
// the recipe's shape, that each component exists, and that each prop it passes is a prop in that source.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RECIPES = join(ROOT, "recipes");
const DIRS = { web: join(ROOT, "components"), native: join(ROOT, "native", "components") };
const themesSrc = readFileSync(join(ROOT, "components", "_shared", "themes.js"), "utf8");
const only = process.argv.slice(2);
// a recipe is a Screen: its category is one of the Screens kind's in categories.json
const SCREENS = new Set(JSON.parse(readFileSync(join(ROOT, "categories.json"), "utf8")).kinds.find((k) => k.id === "screens")?.categories.map((c) => c.id) ?? []);

// the destructured props of `export function Name({ ... })`, as source text
function signature(dir, slug, exportName) {
  const metaPath = join(dir, slug, "meta.json");
  if (!existsSync(metaPath)) return null;
  const meta = JSON.parse(readFileSync(metaPath, "utf8"));
  const file = ["index.jsx", "index.tsx"].map((f) => join(dir, slug, f)).find(existsSync);
  const src = readFileSync(file, "utf8");
  // a section may name a secondary export of the same file ("export": "Ticker")
  const name = exportName ?? meta.export;
  const start = src.search(new RegExp(`export (function ${name}\\(|const ${name} = forwardRef\\()`));
  if (start < 0) return { meta, sig: null, name };
  const open = src.indexOf("{", start);
  let depth = 0, i = open;
  for (; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) break; }
  return { meta, sig: src.slice(open, i + 1) };
}
const hasProp = (sig, key) => new RegExp(`(^|[{,]\\s*)${key}\\b`, "m").test(sig);
// With a rest spread a component passes unknown props to its element, so only attributes an element takes are
// "anything": a prop the component used to have (a renamed `variant`) is not, and is reported.
const isAttribute = (key) => /^(aria-|data-)/.test(key) || /^on[A-Z]/.test(key) || ["id", "className", "style", "title", "role", "tabIndex", "lang", "dir", "hidden", "key", "ref", "children"].includes(key);

let errors = 0, warnings = 0, count = 0;
const say = (slug, level, msg) => { if (level === "error") errors++; else warnings++; console.log(`  ${level === "error" ? "✗" : "!"} ${slug}: ${msg}`); };

for (const f of readdirSync(RECIPES).filter((x) => x.endsWith(".json"))) {
  const slug = f.replace(/\.json$/, "");
  if (only.length && !only.includes(slug)) continue;
  count++;
  const E = (m) => say(slug, "error", m), W = (m) => say(slug, "warn", m);
  let r;
  try { r = JSON.parse(readFileSync(join(RECIPES, f), "utf8")); } catch (e) { E(`not valid JSON: ${e.message}`); continue; }
  for (const k of ["slug", "name", "platform", "description", "intents", "theme", "sections", "notes"]) if (r[k] === undefined) E(`missing "${k}"`);
  if (r.slug !== slug) E(`slug "${r.slug}" does not match file "${f}"`);
  if (r.tier !== "free" && r.tier !== "pro") E(`"tier" must be "free" or "pro", got ${JSON.stringify(r.tier)}`);
  if (!SCREENS.has(r.category)) E(`${r.category === undefined ? 'missing "category"' : `unknown category "${r.category}"`}: use ${[...SCREENS].join(", ")} (categories.json, kind "screens")`);
  if (!DIRS[r.platform]) E(`unknown platform "${r.platform}"`);
  if ((r.intents ?? []).length < 3) E("needs at least 3 intents");
  if (r.theme && !new RegExp(`\\b${r.theme.preset}\\b`).test(themesSrc)) E(`theme preset "${r.theme.preset}" is not in components/_shared/themes.js`);
  if (r.theme && !["dark", "light"].includes(r.theme.mode)) E(`theme mode "${r.theme?.mode}" must be dark or light`);
  if (!r.state?.length) W("no `state` list (which section owns each piece of shared state)");
  if (!r.acceptance?.length) W("no `acceptance` list (what a person must be able to do)");
  else if (r.acceptance.length < 6) W(`only ${r.acceptance.length} acceptance items`);
  const ids = new Set();
  for (const s of r.sections ?? []) {
    if (!s.id) E("a section has no id");
    if (ids.has(s.id)) E(`duplicate section id "${s.id}"`);
    ids.add(s.id);
    if (!s.layout) E(`section "${s.id}": no layout`);
    if (s.component == null) { if (!s.copy && !s.layout) E(`section "${s.id}": hand-written section needs layout or copy`); continue; }
    const c = signature(DIRS[r.platform] ?? DIRS.web, s.component, s.export);
    if (!c) { E(`section "${s.id}": component "${s.component}" does not exist`); continue; }
    if (c.sig === null) { E(`section "${s.id}": ${s.component} has no export "${c.name}"`); continue; }
    if (r.tier === "free" && c.meta.tier === "pro") E(`section "${s.id}": a free recipe uses ${c.meta.name}, which is Pro`);
    const open = /\.\.\.\w+/.test(c.sig);   // a rest spread accepts anything
    for (const p of Object.keys(s.props ?? {})) if (!hasProp(c.sig, p) && !(open && isAttribute(p))) E(`section "${s.id}": "${p}" is not a prop of ${c.meta.name}`);
    // further components used inside the section: { "text-field (name)": { ...props } }, the label in brackets is free text
    for (const [key, props] of Object.entries(s.components ?? {})) {
      const sub = key.replace(/\s*\(.*\)\s*$/, "");
      const k = signature(DIRS[r.platform] ?? DIRS.web, sub);
      if (!k) { E(`section "${s.id}": component "${sub}" does not exist`); continue; }
      if (r.tier === "free" && k.meta.tier === "pro") E(`section "${s.id}": a free recipe uses ${k.meta.name}, which is Pro`);
      const any = /\.\.\.\w+/.test(k.sig ?? "");
      for (const p of Object.keys(props ?? {})) if (!hasProp(k.sig ?? "", p) && !(any && isAttribute(p))) E(`section "${s.id}": "${p}" is not a prop of ${k.meta.name}`);
    }
  }
}
console.log(`\n${count} recipes · ${errors} errors · ${warnings} warnings`);
process.exit(errors ? 1 : 0);
