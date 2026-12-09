// npm run check — enforces the quality bar on every component's meta.json and source.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIRS = [join(ROOT, "components"), join(ROOT, "native", "components")].filter(existsSync);
// categories.json is a tree: kinds, their categories, and subcategories
const KINDS = new Map(JSON.parse(readFileSync(join(ROOT, "categories.json"), "utf8")).kinds.map((k) => [k.id, new Map(k.categories.map((c) => [c.id, c]))]));
const placed = new Set();
const PLATFORMS = new Set(["web", "native", "both"]);
const LEVELS = new Set(["hero", "primitive", "composite", "section", "screen"]);
const STATES = new Set(["default", "hover", "focus", "active", "disabled", "loading", "success", "error", "empty", "open", "selected", "dragging", "scrolled", "collapsed"]);
const evalSrc = readFileSync(join(ROOT, "mcp", "search.test.mjs"), "utf8");
// The `styling` field: the names a customer may build on, promised from the first public release.
// States are the thirteen agreed words, written as data-‹word› with no value. A variable is listed
// without the prefix. Every free web component carries the field (empty lists when it promises nothing); a variable
// of the component's own (--ts-… that is not a theme variable) must be listed, and a listed name must be in source.
const STATE_WORDS = new Set(["disabled", "readonly", "loading", "invalid", "error", "success", "open", "checked", "indeterminate", "selected", "current", "empty", "dragging"]);
const THEME_VARS = new Set();
for (const f of [join(ROOT, "components", "_shared", "themes.js"), join(ROOT, "components", "_shared", "theme.jsx"), join(ROOT, "tokens.json")])
  for (const [n] of readFileSync(f, "utf8").matchAll(/--ts-[a-z0-9-]+/g)) THEME_VARS.add(n);
// themes.js builds most theme names from keys at run time, so they are read from what it returns, for every preset
{
  const { THEMES, themeVars } = await import(join(ROOT, "components", "_shared", "themes.js"));
  for (const preset of Object.keys(THEMES ?? {}).concat([undefined])) for (const mode of ["dark", "light"])
    try { for (const k of Object.keys(themeVars(preset, mode))) if (k.startsWith("--ts-")) THEME_VARS.add(k); } catch {}
}
for (const n of ["--ts-size", "--ts-page", "--ts-radius-button", "--ts-white", "--ts-black"]) THEME_VARS.add(n);
// a family the theme numbers or names (--ts-series-3, --ts-type-h3-size), also when a template cuts the name short
const isThemeVar = (n) => THEME_VARS.has(n) || /^--ts-(type|series|seq|radius|font|shadow|space|motion)(-|$)/.test(n);
function stylingFaults(st, src, all = src) {
  const out = [];
  if (!st || typeof st !== "object" || Array.isArray(st)) return ['missing "styling" ({ root, states, options, variables }; see research/styling-audit/styling-field/STYLING-FIELD.md)'];
  if (!st.root || typeof st.root.element !== "string") out.push('"styling.root" needs "element" (the element className lands on)');
  for (const k of ["states", "options", "variables"]) if (!Array.isArray(st[k])) out.push(`"styling.${k}" must be a list (empty when nothing is promised)`);
  if (out.length) return out;
  for (const e of st.states) {
    if (!STATE_WORDS.has(e.name)) out.push(`styling state "${e.name}" is not one of the thirteen words (${[...STATE_WORDS].join(", ")})`);
    if (!e.when) out.push(`styling state "${e.name}" needs "when"`);
    if (all && !new RegExp(`data-${e.name}\\b`).test(all)) out.push(`styling state "${e.name}": the source never writes data-${e.name}`);
  }
  for (const o of st.options) {
    if (!o.name || !Array.isArray(o.values) || o.absent === undefined) out.push(`styling option ${JSON.stringify(o.name ?? o)} needs name, values and absent`);
    else if (all && !new RegExp(`data-${o.name}\\b`).test(all)) out.push(`styling option "${o.name}": the source never writes data-${o.name}`);
  }
  const listed = new Set();
  for (const v of st.variables) {
    if (!v.name || /^--|^ts-/.test(v.name)) out.push(`styling variable ${JSON.stringify(v.name)}: write the name without the prefix and dashes ("button-fill" for --ts-button-fill)`);
    if (!v.default || !v.does) out.push(`styling variable "${v.name}" needs "default" and "does"`);
    listed.add("--ts-" + v.name);
    if (all && !all.includes("--ts-" + v.name)) out.push(`styling variable "${v.name}": the source never reads --ts-${v.name}`);
  }
  if (src) for (const n of new Set([...src.matchAll(/--ts-[a-z0-9-]+/g)].map((x) => x[0].replace(/-$/, ""))))
    if (!isThemeVar(n) && !listed.has(n)) out.push(`${n} has the prefix but is not in "styling.variables": list it, or give it a private name without the prefix`);
  return out;
}
// what every web component may import without saying so; anything else goes in meta.json "dependencies"
const BASE_PACKAGES = new Set(["react", "react-dom", "motion"]);
const INSTALLED = new Set(Object.keys(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).dependencies ?? {}));

// pull `key = value` defaults out of the component's destructured props
function sourceDefaults(src, name) {
  // a plain function component, or one wrapped in forwardRef so its ref reaches the element
  let start = src.indexOf(`export function ${name}(`);
  if (start < 0) start = src.indexOf(`export const ${name} = forwardRef(function ${name}(`);
  if (start < 0) return null;
  const open = src.indexOf("{", start);
  let depth = 0, i = open;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) break;
  }
  const body = src.slice(open + 1, i);
  const out = {};
  for (const m of body.matchAll(/^\s*(\w+)(?:\s*:\s*\w+)?\s*=\s*(.+?),?\s*$/gm)) {
    let v = m[2].trim().replace(/,$/, "");
    if (/^-?[\d.]+$/.test(v)) v = Number(v);
    else if (v === "true" || v === "false") v = v === "true";
    else if (/^["'].*["']$/.test(v)) v = v.slice(1, -1);
    else v = { expr: v };
    out[m[1]] = v;
  }
  return out;
}

// source of a file plus everything it imports relatively (shared styles provide focus rings, etc.)
// resolve "./x" the way Vite/Metro do: exact file, then .tsx/.ts/.jsx/.js, plus the .web variant
const variants = (p) => [p, ...[".tsx", ".ts", ".jsx", ".js"].flatMap((e) => [p + e, p + ".web" + e])].filter(existsSync);
function withImports(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return "";
  seen.add(file);
  const src = readFileSync(file, "utf8");
  let all = src;
  for (const [, rel] of src.matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)) for (const f of variants(resolve(dirname(file), rel))) all += "\n" + withImports(f, seen);
  return all;
}

// meta.json files git already tracks: a component that is not among them is being created now and needs `added`
let tracked = null;
try { tracked = new Set(execSync("git ls-files -- components native/components", { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n")); } catch { /* not a git checkout: skip the rule */ }

let errors = 0, warnings = 0, count = 0;
// slug -> tier, and slug -> the other components it imports, per platform folder ("free" must never import "pro":
// the free set is what is published as open source, so it has to stand on its own)
const TIERS = new Set(["free", "pro"]);
const tierOf = new Map(), importsOf = new Map();
// class name -> the web components that style it on its own (`.ts-x{...}`, not `.ts-mine .ts-x{...}`)
const bareClasses = new Map();
// A component's whole stylesheet is injected when it mounts, so a class two components both style bare gets
// both sets of rules on any page that holds the two. Each component keeps a prefix of its own.
function bareClassesOf(src) {
  const css = [...src.matchAll(/const \w*CSS\w* = `([\s\S]*?)`;/g)].map((x) => x[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const out = new Set();
  for (const rule of css.matchAll(/(?:^|[{};])\s*([^{};@]+)\{/g)) {
    for (const sel of rule[1].split(",")) {
      // the class alone, with at most a state on it: `.ts-x`, `.ts-x:hover`, `.ts-x[data-on]`. A rule for something
      // inside it (`.ts-x .ts-mine`) or for a variant of it (`.ts-x.is-on`) is not a rule for the class on its own
      const m = sel.trim().match(/^\.(ts-[\w-]+)(?:::?[\w-]+(?:\([^)]*\))?|\[[^\]]*\])*$/);
      if (m) out.add(m[1]);
    }
  }
  return out;
}
// What makes a component render wrongly on a server, or differently there than in the browser.
function serverFaults(src, file = "") {
  const out = [];
  // frameworks with server components (the Next.js App Router) only run a file with hooks if it says so first
  if (file !== "icons.jsx" && !/^"use client";\r?\n/.test(src)) out.push('the file does not start with "use client"; a server component could not import it');
  // the CSS reaches a server that loaded this file late only if the component renders what the style hook returns
  for (const x of src.matchAll(/^[ \t]*(use\w*Styles)\(/gm)) out.push(`${x[1]}(...) called and its result dropped: write const sheetTag = ${x[1]}(...) and render {sheetTag} beside the markup`);
  for (const x of src.matchAll(/\bconst (\w+) = use\w*Styles\(/g)) {
    if (!src.includes(`{${x[1]}}`)) out.push(`${x[1]} holds what a style hook returned and is never rendered: return <>{${x[1]}}...</>`);
  }
  // <Theme> can only write CSS into the server's HTML if the file registered it when it was imported
  const registered = new Set([...src.matchAll(/^registerStyles\(\s*("[^"]+")\s*,\s*(\w+)\s*\);/gm)].map((x) => `${x[1]}, ${x[2]}`));
  for (const x of src.matchAll(/\buseStyles\(\s*("[^"]+")\s*,\s*(\w+)\s*\)/g)) {
    if (!registered.has(`${x[1]}, ${x[2]}`)) out.push(`useStyles(${x[1]}, ${x[2]}) without a top-level registerStyles(${x[1]}, ${x[2]}); the server's HTML would arrive without this CSS`);
  }
  for (const x of src.matchAll(/\buseStyles\(\s*(?!"[^"]+"\s*,\s*\w+\s*\))([^)]*)\)/g)) out.push(`useStyles(${x[1].slice(0, 40)}): pass a literal id and a top-level constant, so the CSS can be registered`);
  if (/\buseLayoutEffect\b/.test(src)) out.push("useLayoutEffect used directly: use useIsoLayoutEffect from _shared/theme.jsx (React warns on every server render)");
  if (/import\s*\{[^}]*\buseReducedMotion\b[^}]*\}\s*from\s*["']motion\/react["']/.test(src)) out.push("useReducedMotion imported from motion/react: use the one in _shared/theme.jsx (it answers no while React hydrates, so the server's HTML matches)");
  if (/<style[^>]*>\s*\{/.test(src)) out.push("a <style> with text children: the server escapes quotes in it; use dangerouslySetInnerHTML or useStyles");
  // a formatter with no locale uses the machine's, and the server's machine is not the reader's
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const x of code.matchAll(/(\.toLocale(?:String|DateString|TimeString|UpperCase|LowerCase)|new Intl\.\w+|\.localeCompare)\(/g)) {
    // the call's arguments, split at top-level commas
    const args = []; let depth = 0, from = x.index + x[0].length, i = from;
    for (; i < code.length; i++) {
      const c = code[i];
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) { if (depth === 0) break; depth--; }
      else if (c === "," && depth === 0) { args.push(code.slice(from, i).trim()); from = i + 1; }
    }
    if (code.slice(from, i).trim()) args.push(code.slice(from, i).trim());
    const locale = args[x[1] === ".localeCompare" ? 1 : 0];
    if (!locale || locale === "undefined") out.push(`${x[1].replace(/^\./, "")}() with no locale: pass useLocale()'s value (the server and the browser would format differently)`);
  }
  return [...new Set(out)];
}
// Font sizes are whole pixels. A half pixel is drawn differently from one browser and one screen to the next, and
// the kit had 713 of them until 2026-11-25, when each went to a whole pixel (up, unless up wrapped or cut off a part
// that sits on one line). Three places a size is written: CSS (font-size and the font shorthand), a style object
// (fontSize: 12.5) and a size table in code (font: 14.5, fs: 13.5).
// A showpiece's stage. `bg` is either one value, the piece's own scene, painted the same in both colour modes, or
// { light, dark }, a ground for each mode. `theme` says which ink reads on the ground ("light" ground, dark ink;
// "dark" ground, light ink), in the same two shapes; with a ground for each mode it may be left out, and the ink
// follows the mode. A single scene with a light ground would glare on a dark page, so it is refused: only the
// page's own paper, var(--ts-bg), may be named once and stand for both.
function stageFaults(stage) {
  if (stage == null) return [];
  const out = [], INK = new Set(["light", "dark"]);
  const text = (v) => typeof v === "string" && v.trim() !== "";
  const sided = (v) => v && typeof v === "object" && !Array.isArray(v);
  const both = (v, ok) => Object.keys(v).length === 2 && ok(v.light) && ok(v.dark);
  const { bg, theme } = stage;
  if (sided(bg)) { if (!both(bg, text)) out.push("stage.bg for each mode is { light, dark }, both given, nothing else"); }
  else if (!text(bg)) out.push("stage.bg is a CSS background, or { light, dark } with one for each mode");
  if (sided(theme)) {
    if (!both(theme, (v) => INK.has(v))) out.push('stage.theme for each mode is { light, dark }, each "light" or "dark"');
    else if (!sided(bg)) out.push("stage.theme has a value for each mode but stage.bg is one scene: give bg as { light, dark } too");
  } else if (theme !== undefined && !INK.has(theme)) out.push('stage.theme is "light" or "dark", or { light, dark }');
  else if (sided(bg) && theme !== undefined) out.push("stage.bg has a ground for each mode, so a single stage.theme is not read: leave it out or give { light, dark }");
  else if (text(bg) && theme === undefined) out.push('stage.theme is missing: say "dark" or "light" for the one scene');
  if (text(bg) && theme === "light" && bg.trim() !== "var(--ts-bg)") out.push("stage: one fixed light ground glares on a dark page. Give stage.bg as { light, dark }, or use var(--ts-bg)");
  return out;
}

function fractionalFontSizes(src) {
  const text = src.replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length));
  const out = [];
  for (const d of text.matchAll(/((?<![\w-])font(?:-size)?\s*:\s*)([^;}\n`]*)/g)) for (const m of d[2].matchAll(/\d*\.\d+px/g)) out.push(m[0]);
  for (const m of text.matchAll(/\b(?:fontSize|font|fs)\s*:\s*(\d*\.\d+)\b(?!px|em|rem|%|\w)/g)) out.push(m[1]);
  for (const m of text.matchAll(/\b(?:fontSize|fs)\s*:\s*["'`]\s*(\d*\.\d+px)/g)) out.push(m[1]);   // a quoted size in a style object
  return [...new Set(out)];
}
const report = (slug, level, msg) => {
  if (level === "error") errors++; else warnings++;
  console.log(`  ${level === "error" ? "✗" : "!"} ${slug}: ${msg}`);
};

for (const dir of DIRS) {
  for (const slug of readdirSync(dir).filter((d) => !d.startsWith("_") && !d.startsWith("."))) {
    const metaPath = join(dir, slug, "meta.json");
    if (!existsSync(metaPath)) continue;
    count++;
    const m = JSON.parse(readFileSync(metaPath, "utf8"));
    const srcFile = ["index.jsx", "index.tsx"].map((f) => join(dir, slug, f)).find(existsSync);
    const E = (msg) => report(slug, "error", msg);
    const W = (msg) => report(slug, "warn", msg);

    for (const k of ["name", "slug", "export", "order", "kind", "category", "platform", "level", "description", "intents", "tags", "usage", "controls"])
      if (m[k] === undefined) E(`missing "${k}"`);
    if (m.slug !== slug) E(`slug "${m.slug}" does not match folder "${slug}"`);
    if (m.added !== undefined && !(/^\d{4}-\d{2}-\d{2}$/.test(m.added) && Number.isFinite(Date.parse(m.added)))) E(`"added" must be a date like "2026-11-21", got ${JSON.stringify(m.added)}`);
    if (tracked && tracked.size > 1 && m.added === undefined && !tracked.has(relative(ROOT, metaPath).split("\\").join("/"))) E(`new component without "added": set it to today's date (YYYY-MM-DD) so the gallery shows its New bubble`);
    const cat = KINDS.get(m.kind)?.get(m.category);
    if (m.kind === "screens") E(`kind "screens" is for recipes; a component is "components" or "bands"`);
    else if (m.kind && !KINDS.has(m.kind)) E(`unknown kind "${m.kind}" (categories.json)`);
    else if (m.kind && m.category && !cat) E(`unknown category "${m.category}" under kind "${m.kind}" (categories.json)`);
    else if (cat) {
      const subs = cat.subcategories ?? [];
      if (subs.length && !m.subcategory) E(`missing "subcategory": ${cat.name} has ${subs.map((s) => s.id).join(", ")}`);
      else if (m.subcategory && !subs.some((s) => s.id === m.subcategory)) E(`unknown subcategory "${m.subcategory}" under "${m.category}"${subs.length ? `: use ${subs.map((s) => s.id).join(", ")}` : " (it has none)"}`);
      if (cat.interim && m.platform !== "native") E(`category "${m.category}" is the holding place for native patterns; give a web component a real category`);
      placed.add(`${m.kind}/${m.category}`); if (m.subcategory) placed.add(`${m.kind}/${m.category}/${m.subcategory}`);
    }
    if (m.platform && !PLATFORMS.has(m.platform)) E(`unknown platform "${m.platform}"`);
    if (m.level && !LEVELS.has(m.level)) E(`unknown level "${m.level}"`);
    if ((m.intents ?? []).length < 3) E("needs at least 3 intents");
    if ((m.tags ?? []).length < 3) E("needs at least 3 tags");
    if (m.level === "hero" && !m.stage) E("hero components need a stage {bg, accent, theme}");
    for (const e of stageFaults(m.stage)) E(e);
    if (m.level !== "hero" && !m.states?.length) E("non-hero components must list their designed states");
    for (const s of m.states ?? []) if (!STATES.has(s)) E(`unknown state "${s}"`);

    for (const c of m.controls ?? []) {
      if (c.type === "range") {
        if (!(c.min < c.max)) E(`${c.key}: min must be < max`);
        if (c.default < c.min || c.default > c.max) E(`${c.key}: default ${c.default} outside ${c.min}–${c.max}`);
      } else if (c.type === "select" || c.type === "color") {
        const vals = (c.options ?? []).map((o) => (o !== null && typeof o === "object" ? o.value : o));
        if (!vals.includes(c.default)) E(`${c.key}: default not in options`);
      } else if (c.type === "toggle") {
        if (typeof c.default !== "boolean") E(`${c.key}: toggle default must be boolean`);
      } else if (c.type === "text") {
        if (typeof c.default !== "string") E(`${c.key}: text default must be a string`);
      } else E(`${c.key}: unknown control type "${c.type}"`);
    }
    for (const [p, vals] of Object.entries(m.presets ?? {}))
      for (const k of Object.keys(vals)) if (!m.controls.some((c) => c.key === k)) E(`preset "${p}" sets unknown prop "${k}"`);
    for (const k of Object.keys(m.previewProps ?? {})) if (!m.controls.some((c) => c.key === k)) E(`previewProps sets unknown prop "${k}"`);
    for (const k of Object.keys(m.demoProps ?? {})) if (!m.controls.some((c) => c.key === k)) E(`demoProps sets unknown prop "${k}"`);
    for (const p of m.dataProps ?? []) if (!p.key || !p.type || !p.description) E(`dataProps entry ${JSON.stringify(p.key ?? p)} needs key, type and description`);
    if (m.previewState && !(m.states ?? []).includes(m.previewState)) E(`previewState "${m.previewState}" is not one of its states`);

    if (!srcFile) { E("missing index.jsx / index.tsx"); continue; }
    const src = readFileSync(srcFile, "utf8");
    const defs = sourceDefaults(src, m.export);
    if (!defs) E(`source has no "export function ${m.export}(" (or forwardRef(function ${m.export}()`);
    else
      for (const c of m.controls ?? []) {
        if (!(c.key in defs)) E(`prop "${c.key}" has no default in source`);
        else if (typeof defs[c.key] !== "object" && defs[c.key] !== c.default) E(`prop "${c.key}": source default ${JSON.stringify(defs[c.key])} ≠ meta ${JSON.stringify(c.default)}`);
      }
    // content props (arrays, objects, nodes, handlers) are documented in dataProps: each must exist in the source
    if (defs) {
      const open = src.indexOf("{", src.search(new RegExp(`export (function ${m.export}\\(|const ${m.export} = forwardRef\\()`)));
      const end = src.slice(open).match(/\n\}(, ref)?\) \{/);
      const sig = src.slice(open, open + (end?.index ?? 0)) + (end?.[1] ? "\nref," : "");   // a forwarded ref counts as a prop
      for (const p of m.dataProps ?? []) if (!new RegExp(`^\\s*${p.key}\\b`, "m").test(sig)) E(`dataProps "${p.key}" is not a prop in source`);
    }

    if (m.level !== "hero") {
      // a component whose data is colour (a colour picker) may opt out for its data, never for its styling:
      // with the directive, only the CSS template is checked
      const allow = /tweensmith:\s*allow-hex/.test(src);
      const scope = allow ? (src.match(/const CSS = `([\s\S]*?)`;/)?.[1] ?? "") : src;
      const hex = [...scope.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((x) => x[0]);
      if (hex.length) E(`hardcoded colours (${[...new Set(hex)].slice(0, 4).join(", ")}): use --ts-* variables`);
      // only components that can take focus need a focus style
      const interactive = /<button|<input|<textarea|<select|<a\s|tabIndex|role="(button|slider|switch|checkbox|radio|tab|option|combobox|spinbutton)"/.test(withImports(srcFile));
      if (m.platform !== "native" && interactive && !/focus-visible|focus-within/.test(withImports(srcFile))) E("no :focus-visible style (own or imported)");
      if (m.platform !== "native" && !/useReducedMotion|reducedMotion|prefers-reduced-motion/.test(withImports(srcFile))) W("does not check reduced motion (own or imported; relies on MotionConfig)");
    }
    if (m.platform === "native") {
      const all = withImports(srcFile);
      // native quality bar: Reduce Motion respected, roles on anything you can press or drag
      if (!/useReducedMotion/.test(all)) E("native component must read useReducedMotion() (Reanimated) and calm its motion");
      if (/<Pressable|GestureDetector|onPress=/.test(src) && !/\brole=|accessibilityRole=/.test(src)) E("pressable or gesture UI without role / accessibilityRole");
      if (/\buseAnimatedStyle\b/.test(src) && /\bAnimated\.timing\b|requestAnimationFrame/.test(src)) W("JS-thread animation mixed with Reanimated: keep motion on the UI thread");
    }
    // packages a web component imports, beyond the three every component may use, are declared in meta.json
    // ("dependencies": ["@scope/name"]) so the MCP install line names them, and are installed here
    if (m.platform !== "native") {
      const pkgOf = (spec) => (spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
      const used = new Set([...withImports(srcFile).matchAll(/^import\s[^;]*?\sfrom\s+["']([^."'][^"']*)["']/gm)].map((x) => pkgOf(x[1])).filter((n) => !BASE_PACKAGES.has(n)));
      const declared = new Set(m.dependencies ?? []);
      for (const n of used) if (!declared.has(n)) E(`imports "${n}" but meta.json "dependencies" does not list it`);
      for (const n of declared) {
        if (!used.has(n)) E(`"dependencies" lists "${n}" but nothing imports it`);
        if (!INSTALLED.has(n)) E(`"dependencies" lists "${n}" but package.json does not`);
      }
    }
    if (!evalSrc.includes(`"${slug}"`)) E("no query in mcp/search.test.mjs expects this component");
    if (m.platform !== "native" && (m.tier === "free" || m.styling !== undefined)) for (const msg of stylingFaults(m.styling, src, withImports(srcFile))) E(msg);
    if (m.tier === undefined) E('missing "tier" ("free" or "pro")');
    else if (!TIERS.has(m.tier)) E(`unknown tier "${m.tier}" ("free" or "pro")`);
    tierOf.set(dir + "/" + slug, m.tier);
    if (srcFile) importsOf.set(dir + "/" + slug, [...new Set([...readFileSync(srcFile, "utf8").matchAll(/^import\s[^;]*?\sfrom\s+["']\.\.\/([a-z0-9-]+)(?:\/[^"']*)?["']/gm)].map((x) => x[1]))].filter((d) => !d.startsWith("_")).map((d) => dir + "/" + d));
    if (m.platform !== "native" && srcFile) for (const c of bareClassesOf(readFileSync(srcFile, "utf8"))) bareClasses.set(c, [...(bareClasses.get(c) ?? []), slug]);
  }
}
for (const [key, deps] of importsOf) {
  if (tierOf.get(key) !== "free") continue;
  for (const d of deps) if (tierOf.get(d) === "pro") report(key.split("/").pop(), "error", `a free component imports the pro component "${d.split("/").pop()}"; move what it needs into _shared or a free component`);
}
// every web source file, the shared ones included
{
  const web = join(ROOT, "components");
  for (const d of readdirSync(web).filter((d) => !d.startsWith("."))) {
    if (!statSync(join(web, d)).isDirectory()) continue;
    for (const f of readdirSync(join(web, d)).filter((f) => f.endsWith(".jsx") && !(d === "_shared" && f === "theme.jsx"))) {
      for (const msg of serverFaults(readFileSync(join(web, d, f), "utf8"), d === "_shared" ? f : "")) report(d === "_shared" || f !== "index.jsx" ? `${d}/${f}` : d, "error", msg);
    }
    // a shared file's styles land on every page that holds a component built on it, so its bare classes count too
    if (d === "_shared") for (const f of readdirSync(join(web, d)).filter((f) => f.endsWith(".jsx"))) {
      for (const c of bareClassesOf(readFileSync(join(web, d, f), "utf8"))) bareClasses.set(c, [...(bareClasses.get(c) ?? []), `_shared/${f}`]);
    }
    // A component's plain part, core.js: the functions a server must be able to call (a Server Component, a route
    // handler). It stays plain: no "use client", no React, no component, no package; only plain .js from _shared.
    // The component beside it draws with the same functions, so the two cannot drift apart.
    if (d !== "_shared" && existsSync(join(web, d, "core.js"))) {
      const core = readFileSync(join(web, d, "core.js"), "utf8");
      if (/^\s*["']use client["']/m.test(core)) report(`${d}/core.js`, "error", 'core.js is marked "use client": it is the part a server calls, so it must not be');
      for (const [, from] of core.matchAll(/^[ \t]*(?:import\s+(?:[^;'"]*?\sfrom\s+)?|export\s+(?:\*|\{[^}]*\})\s*from\s+)["']([^"']+)["']/gm)) {
        if (!/^\.\.\/_shared\/[\w.-]+\.js$/.test(from)) report(`${d}/core.js`, "error", `core.js imports "${from}": it may import only plain .js files from _shared (no React, no component, no package)`);
      }
      if (/\bimport\s*\(|\brequire\s*\(/.test(core)) report(`${d}/core.js`, "error", "core.js loads a module at run time: its imports must be static and plain");
      const index = ["index.jsx", "index.tsx"].map((f) => join(web, d, f)).find(existsSync);
      if (index && !/from\s+["']\.\/core(?:\.js)?["']/.test(readFileSync(index, "utf8"))) report(d, "error", "core.js exists and the component does not import it: the function and the picture must share one source");
    }
    // A plain core.js may repeat numbers it cannot import: a shared file's private constant (track.js exports only
    // SPRINGS), or a token (tokens.json is not a plain .js file). A copy is safe only while it is checked, so the
    // component's meta.json lists each one under "checks.copies" and each is compared with its source here:
    // { name, pattern } finds the copy in core.js (the first group is the value); { from, fromPattern } finds the
    // source in a file under components/, or { token, scale } reads it from tokens.json.
    const copies = existsSync(join(web, d, "meta.json")) ? JSON.parse(readFileSync(join(web, d, "meta.json"), "utf8")).checks?.copies ?? [] : [];
    if (copies.length && existsSync(join(web, d, "core.js"))) {
      const core = readFileSync(join(web, d, "core.js"), "utf8");
      const tokens = JSON.parse(readFileSync(join(ROOT, "tokens.json"), "utf8"));
      const val = (src, re) => { const m = src.match(re); return m ? Function(`"use strict"; return (${m[1]});`)() : undefined; };
      const pairs = copies.map((c) => {
        const mine = val(core, new RegExp(c.pattern));
        if (c.token) {
          const t = c.token.split(".").reduce((o, k) => o?.[k], tokens);
          return [c.name, mine, t === undefined ? undefined : typeof t === "number" ? t * (c.scale ?? 1) : t, `tokens.json ${c.token}`];
        }
        const file = join(web, c.from);
        return [c.name, mine, existsSync(file) ? val(readFileSync(file, "utf8"), new RegExp(c.fromPattern)) : undefined, c.from + (c.where ? ` (${c.where})` : "")];
      });
      for (const [name, mine, theirs, where] of pairs) {
        if (mine === undefined || theirs === undefined || Number.isNaN(theirs)) report(`${d}/core.js`, "error", `${name} could not be compared with ${where}: the copy in core.js or its source has changed shape`);
        else if (JSON.stringify(mine) !== JSON.stringify(theirs)) report(`${d}/core.js`, "error", `${name} is ${JSON.stringify(mine)} here and ${JSON.stringify(theirs)} in ${where}: core.js would no longer compute what the kit does`);
      }
    }
    for (const f of readdirSync(join(web, d)).filter((f) => /\.(jsx|js)$/.test(f))) {
      const found = fractionalFontSizes(readFileSync(join(web, d, f), "utf8"));
      if (found.length) report(d === "_shared" || f !== "index.jsx" ? `${d}/${f}` : d, "error", `font size ${found.slice(0, 4).join(", ")}${found.length > 4 ? ` and ${found.length - 4} more` : ""}: a font size is a whole number of pixels. Round it up, or down if up wraps or cuts off a part that sits on one line`);
    }
  }
}
for (const [c, owners] of bareClasses) {
  if (owners.length > 1) report(owners.join(" + "), "error", `both style the class "${c}" on its own; on a page with both, each gets the other's rules. Give one a prefix of its own`);
}

// generated native files must match the web sources of truth
if (existsSync(join(ROOT, "native"))) {
  const { nativeFiles } = await import("./sync-native.mjs");
  for (const [file, text] of Object.entries(nativeFiles())) {
    if (!existsSync(file) || readFileSync(file, "utf8") !== text) report(file.replace(ROOT + "/", ""), "error", "out of date: run npm run sync:native");
  }
}
// a category or subcategory with nothing in it is a name with no address behind it (screens are checked with the recipes)
for (const [kind, cats] of KINDS) if (kind !== "screens") for (const c of cats.values()) {
  if (!placed.has(`${kind}/${c.id}`)) report("categories.json", "error", `category "${c.id}" has no component`);
  for (const s of c.subcategories ?? []) if (!placed.has(`${kind}/${c.id}/${s.id}`)) report("categories.json", "error", `subcategory "${c.id}/${s.id}" has no component`);
}
console.log(`\n${count} components · ${errors} errors · ${warnings} warnings`);
process.exit(errors ? 1 : 0);
