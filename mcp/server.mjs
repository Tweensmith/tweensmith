#!/usr/bin/env node
// Tweensmith MCP server: serves the component library to Claude (or any MCP client).
// Reads the same files the gallery renders, so tuning a component updates what the AI receives.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { search, MAX_QUERY } from "./search.mjs";
import { THEMES, themeVars } from "../components/_shared/themes.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COMP_DIRS = [join(ROOT, "components"), join(ROOT, "native", "components")].filter(existsSync);
const RECIPES = join(ROOT, "recipes");
const PREVIEWS = join(ROOT, "previews");
const read = (p) => readFileSync(p, "utf8");
const HERE = dirname(fileURLToPath(import.meta.url));
// the package.json that describes this copy: beside the server in a published package, one folder up in the kit
const PACKAGE = [HERE, ROOT].map((dir) => { try { return JSON.parse(read(join(dir, "package.json"))); } catch { return null; } }).find(Boolean) ?? {};
const VERSION = typeof PACKAGE.version === "string" && PACKAGE.version ? PACKAGE.version : "0.0.0";
// previews are made by a script only the kit has; a copy without it can only say that it has none
const CAN_MAKE_PREVIEWS = !!PACKAGE.scripts?.previews;
// categories.json is a tree: kinds (components, bands, screens), their categories, and subcategories.
// Flattened here to its categories, each carrying its kind, in tree order.
const categories = () => JSON.parse(read(join(ROOT, "categories.json"))).kinds.flatMap((k) => k.categories.map((c) => ({ kind: k.id, kindName: k.name, ...c })));
const recipes = () => existsSync(RECIPES) ? readdirSync(RECIPES).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(read(join(RECIPES, f)))) : [];

function load() {
  return COMP_DIRS.flatMap((base) =>
    readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("_") && existsSync(join(base, d.name, "meta.json")))
      .map((d) => ({ ...JSON.parse(read(join(base, d.name, "meta.json"))), dir: join(base, d.name), base }))
  ).sort((a, b) => a.order - b.order);
}

const matches = (m, f = {}) =>
  (!f.kind || m.kind === f.kind) &&
  (!f.category || m.category === f.category) &&
  (!f.subcategory || m.subcategory === f.subcategory) &&
  (!f.level || m.level === f.level) &&
  (!f.platform || m.platform === f.platform || m.platform === "both") &&
  (!f.tier || m.tier === f.tier);

// What this copy of the library does not hold. A filter no loaded record can meet is answered with that, not with
// "nothing fits": a copy with the free web components only has no native ones and no Pro ones to find.
const absent = (all, f = {}) => [
  f.platform && !all.some((m) => m.platform === f.platform || m.platform === "both")
    ? (f.platform === "native"
      ? "This copy of the library holds no React Native components, only web ones. Do not put a web component in a React Native or Expo app: use a copy of the library that has the native set, or build the screen from get_design_tokens."
      : "This copy of the library holds no web components.")
    : "",
  f.tier && !all.some((m) => m.tier === f.tier)
    ? (f.tier === "pro"
      ? "This copy of the library holds the free components only; the Pro set is not in it. Ask again without tier, or with tier: 'free'."
      : "This copy of the library holds no free components. Ask again without tier.")
    : "",
].filter(Boolean).join(" ");

const summary = (m) => ({
  slug: m.slug, name: m.name, export: m.export, kind: m.kind, category: m.category, ...(m.subcategory ? { subcategory: m.subcategory } : {}),
  platform: m.platform, level: m.level, tier: m.tier,
  description: m.description, intents: m.intents, usage: m.usage, states: m.states, presets: Object.keys(m.presets ?? {}),
  ...(m.added ? { added: m.added } : {}),
});
// the short form of a summary: enough to choose from a long list
const short = (m) => ({
  slug: m.slug, name: m.name, kind: m.kind, category: m.category, ...(m.subcategory ? { subcategory: m.subcategory } : {}),
  platform: m.platform, tier: m.tier, description: String(m.description).match(/^.*?[.!?](?=\s|$)/)?.[0] ?? m.description,
});
const text = (obj) => ({ content: [{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) }] });
// what a caller sent, said back to it: never more than a line of it
const clip = (s, n = 80) => { const t = String(s); return t.length > n ? t.slice(0, n) + "…" : t; };
// a component by its slug or its export name: the only way a caller's words become a path
const find = (all, slug) => all.find((c) => c.slug === slug || c.export === slug);

// The TypeScript declaration that describes a web source file: beside it where the folder was copied with its types
// (the public copy and the published package), else among the kit's generated ones. Both hold the same text.
function declarationOf(file, base) {
  if (!/\.jsx?$/.test(file)) return null;
  const beside = file.replace(/\.jsx?$/, ".d.ts");
  if (existsSync(beside)) return beside;
  const rel = relative(base, file).split(sep).join("/");
  const own = /^([a-z0-9-]+)\/index\.jsx?$/.exec(rel), shared = /^_shared\/([^/]+)\.jsx?$/.exec(rel);
  const kit = own ? join(ROOT, "types", "components", `${own[1]}.d.ts`) : shared ? join(ROOT, "types", "runtime", `${shared[1]}.d.ts`) : null;
  return kit && existsSync(kit) ? kit : null;
}

// Collect the component file plus every relative import it reaches (recursively),
// so the AI gets everything needed to run it: art, theme, shared helpers.
function withDeps(m) {
  const entry = ["index.jsx", "index.tsx"].map((f) => join(m.dir, f)).find(existsSync);
  const files = {};
  // inside the components folder itself: a sibling folder whose name only begins the same way is not
  const inside = (file) => { const rel = relative(m.base, file); return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel); };
  const visit = (file) => {
    const key = relative(m.base, file);
    if (files[key] !== undefined) return;
    const src = read(file);
    files[key] = src;
    // its declaration goes with it, so the copied folder type-checks in a TypeScript project as it does from the registry
    const decl = m.platform === "native" ? null : declarationOf(file, m.base);
    if (decl) files[key.replace(/\.jsx?$/, ".d.ts")] = read(decl);
    for (const [, rel] of src.matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)) {
      const p = resolve(dirname(file), rel);
      // extensionless native imports: ship every platform variant (haptics.ts and haptics.web.ts)
      const found = [p, ...[".tsx", ".ts", ".jsx", ".js"].flatMap((e) => [p + e, p + ".web" + e])].filter((f) => existsSync(f) && !statSync(f).isDirectory());
      for (const f of found) if (inside(f)) visit(f);
    }
  };
  visit(entry);
  return files;
}

const FILTERS = {
  kind: z.enum(["components", "bands"]).optional().describe("'components' for the parts you compose, 'bands' for page sections"),
  category: z.string().optional().describe("Category id from list_categories, e.g. 'forms', 'overlays', or 'pricing' under bands"),
  subcategory: z.string().optional().describe("Subcategory id from list_categories, e.g. 'pickers', 'menus'"),
  platform: z.enum(["web", "native"]).optional().describe("'web' for React DOM apps, 'native' for React Native / Expo apps"),
  tier: z.enum(["free", "pro"]).optional().describe("'free' for the free Core only, 'pro' for the Pro set only; leave out for both"),
};

const server = new McpServer({ name: "tweensmith", version: VERSION });

server.registerTool(
  "list_categories",
  { title: "List categories", description: "The library's structure: every category with its kind (components: the parts you compose; bands: page sections; screens: whole-screen recipes), a description, its subcategories, counts and the slugs in each. Start here to see the shape of the library.", inputSchema: {} },
  async () => {
    const all = load(), screens = recipes();
    // coreDescription is the sentence the public tree uses for a category; this catalogue has everything, so it is left out
    return text(categories().map(({ subcategories, coreDescription, ...c }) => {
      if (c.kind === "screens") { const mine = screens.filter((r) => r.category === c.id); return { ...c, count: mine.length, recipes: mine.map((r) => r.slug) }; }
      const mine = all.filter((m) => m.kind === c.kind && m.category === c.id);
      const subs = (subcategories ?? []).map((s) => { const items = mine.filter((m) => m.subcategory === s.id); return { ...s, count: items.length, components: items.map((m) => m.slug) }; });
      const sorted = subs.flatMap((s) => s.components);
      return { ...c, count: mine.length, free: mine.filter((m) => m.tier === "free").length, ...(subs.length ? { subcategories: subs } : {}), components: [...sorted, ...mine.map((m) => m.slug).filter((s) => !sorted.includes(s))] };
    }));
  }
);

server.registerTool(
  "list_components",
  {
    title: "List components",
    description: "List Tweensmith components with purpose, intents, usage guidance, designed states, preset names and tier (free or pro). Filter by kind, category, subcategory, platform, tier or level (hero, primitive, composite, section, screen). The full list is long; pass brief: true to choose from a short form first.",
    inputSchema: { ...FILTERS, level: z.enum(["hero", "primitive", "composite", "section", "screen"]).optional(), brief: z.boolean().optional().describe("true for the short form: slug, name, place, platform, tier and the first sentence of the description") },
  },
  // a filter this copy cannot meet is answered with an empty list and the reason, still as data
  async ({ brief, ...f }) => { const all = load(), none = absent(all, f); return text(none ? { components: [], note: none } : all.filter((m) => matches(m, f)).map(brief ? short : summary)); }
);

server.registerTool(
  "search_components",
  {
    title: "Search components",
    description: "Find components for a UI need described in plain words ('submit button that shows it is saving', 'browse an art collection', 'dashboard section switcher'). Ranked, with the fields that matched and each match's tier (free or pro). Pass platform:'native' when building a React Native app, tier:'free' to search the free Core only.",
    inputSchema: { query: z.string().describe("What the interface needs to do"), ...FILTERS },
  },
  async ({ query, ...f }) => {
    const all = load(), hits = search(all.filter((m) => matches(m, f)), query);
    // the search reads the first MAX_QUERY characters; the answer says so and gives back no more than that
    const long = query.length > MAX_QUERY;
    const asked = { query: clip(query, MAX_QUERY), ...(long ? { queryNote: `Only the first ${MAX_QUERY} characters of the query were read.` } : {}) };
    if (!hits.length) return text({ ...asked, matches: [], note: absent(all, f) || "No component fits. Build new UI from get_design_tokens (theme variables, springs) and follow get_guidelines." });
    return text({ ...asked, matches: hits.slice(0, 5).map((h) => ({ ...summary(h.m), score: h.score, matched: h.why })) });
  }
);

// The usage snippet of get_component. A component with content props ships a worked example in its record; a
// preset, or a component with none, gets the plain tag with its values. Tags alone (one, or several with
// comments between them) are wrapped in the theme. An example with statements of its own (state, data, a
// function) is given as written under a line that says where the theme goes, because JSX cannot hold a
// statement. An import the example makes is never made twice: it goes to the head, with the path this server uses.
const EXAMPLE_IMPORT = /^import\s+\{([^}]*)\}\s+from\s+(["'])([^"']+)\2;?[ \t]*(?:\n|$)/gm;
const JSX_LINE = /^(?:<|\{|\/\/|\/>|>|\)|\}|\])/;   // what a line at the margin starts with when the example is tags alone
function usageSnippet(m, example, props) {
  const themed = m.level !== "hero", native = m.platform === "native";
  const own = `./components/${m.slug}`;
  const local = (from) => from === `./${m.slug}` ? own : from.replace(/^@tweensmith\/ui\/([a-z0-9-]+)$/, "./components/$1");
  const bound = (spec) => spec.split(/\s+as\s+/).pop().trim();
  const specs = (list) => list.split(",").map((s) => s.trim()).filter(Boolean);
  const head = [];   // the example's imports that move to the head: [{ from, names }]
  const take = (from, names) => { const at = head.find((h) => h.from === from); if (at) at.names.push(...names.filter((n) => !at.names.includes(n))); else head.push({ from, names: [...names] }); };
  let body = example ?? `<${m.export}${props.length ? "\n  " + props.join("\n  ") + "\n" : " "}/>`;
  // tags alone, once its imports are set aside?
  const bare = body.replace(EXAMPLE_IMPORT, "");
  const margin = bare.split("\n").filter((l) => l && !/^\s/.test(l));
  const tags = margin.length > 0 && margin.every((l) => JSX_LINE.test(l));
  const kept = [];   // names an import left in place already binds
  if (tags) body = body.replace(EXAMPLE_IMPORT, (_, list, q, from) => (take(local(from), specs(list)), "")).replace(/^\n+/, "");
  else {
    // the imports that open the example move up; one further down stays where it is, with the kit's path
    const opening = /^(?:import\s+\{[^}]*\}\s+from\s+["'][^"']+["'];?[ \t]*(?:\n|$)|[ \t]*\n)+/.exec(body)?.[0] ?? "";
    opening.replace(EXAMPLE_IMPORT, (_, list, q, from) => (take(local(from), specs(list)), ""));
    body = body.slice(opening.length).replace(EXAMPLE_IMPORT, (line, list, q, from) => (kept.push(...specs(list).map(bound)), line.replace(q + from + q, q + local(from) + q)));
  }
  // the package path anywhere else in the example (a comment that shows a second import) is this server's too
  body = body.replace(/(["'])@tweensmith\/ui\//g, "$1./components/");
  const has = (name) => kept.includes(name) || head.some((h) => h.names.some((s) => bound(s) === name));
  // a component with further named exports (Stat Card ships StatGroup) imports the ones its example uses
  const mine = native ? [m.export] : [m.export, ...(m.exports ?? []).map((e) => e.export).filter((n) => example?.includes("<" + n))];
  const wraps = tags && (themed || native), usesTheme = !native && /<Theme[\s>]/.test(body);
  const lines = [];
  const line = (from, names) => { const need = names.filter((n) => !has(n)); const at = head.find((h) => h.from === from); if (at) head.splice(head.indexOf(at), 1); const place = (n) => { const i = names.indexOf(bound(n)); return i < 0 ? names.length : i; }; const all = [...need, ...(at?.names ?? [])].sort((a, b) => place(a) - place(b)); if (all.length) lines.push(`import { ${all.join(", ")} } from "${from}";`); };
  if (native && wraps) { line("react-native-gesture-handler", ["GestureHandlerRootView"]); line("react-native-safe-area-context", ["SafeAreaProvider"]); line("./components/_shared/theme", ["NativeTheme"]); }
  else if (!native && ((wraps && themed) || usesTheme)) line("./components/_shared/theme", ["Theme"]);
  line(own, mine);
  for (const h of [...head]) line(h.from, []);
  const top = lines.join("\n") + "\n\n";
  if (wraps) {
    // a comment between two tags is written the way JSX holds one
    const inner = body.replace(/^\/\/[ \t]?(.*)$/gm, (all, words) => (words.includes("*/") ? all : `{/* ${words} */}`));
    return native
      ? `${top}<GestureHandlerRootView style={{ flex: 1 }}>\n  <SafeAreaProvider>\n    <NativeTheme preset="tweensmith">\n      ${inner.replace(/\n/g, "\n      ")}\n    </NativeTheme>\n  </SafeAreaProvider>\n</GestureHandlerRootView>`
      : `${top}<Theme preset="tweensmith" mode="dark">\n  ${inner.replace(/\n/g, "\n  ")}\n</Theme>`;
  }
  if (tags || usesTheme || !(themed || native)) return top + body;
  const where = native
    ? `// Wrap the app once: <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><NativeTheme preset="tweensmith">…, NativeTheme from "./components/_shared/theme".`
    : `// Wrap the app once: <Theme preset="tweensmith" mode="dark" page>…</Theme>, Theme from "./components/_shared/theme".`;
  return `${top}${where}\n${body}`;
}

server.registerTool(
  "get_component",
  {
    title: "Get component",
    description: "Full source code plus every shared file it imports (each with its TypeScript declaration, a .d.ts beside it, where the library has one: copy both), the props schema with tested ranges, designed states, presets, tier (free or pro), keyboard keys and screen-reader notes where recorded, install line and a ready-to-paste usage snippet. Use the source as-is and customise through props. Where the answer has a `styling` field, it is the whole list of what may be restyled from outside: `styling.root` is the element `className` and the attributes land on; each of `styling.states` is written as a bare `data-‹name›` attribute while that state is on (on the part its `on` names, else on the root); each of `styling.options` is an attribute under the prop's own name; each of `styling.variables` is a CSS variable read with the prefix (`kbd-fill` is `--ts-kbd-fill`), set in `style`, by a class on the component or on any element around it. Write selectors and overrides only from that list: inner class names and anything not listed are private and may change. The source is most of the answer: pass detail: 'reference' for everything but the source (props, data shapes, example, states, keys) when the component is already in the project or you are still choosing, and shared: false after your first call so the shared files (theme, icons, helpers) are not sent again.",
    inputSchema: {
      slug: z.string().describe("Component slug from list/search, e.g. 'button'"),
      preset: z.string().optional().describe("Optional preset name to bake into the usage snippet"),
      detail: z.enum(["full", "reference"]).optional().describe("'full' (default) includes the source files; 'reference' leaves them out and lists their names and sizes"),
      shared: z.boolean().optional().describe("false leaves out the contents of the _shared files and lists their names; each component needs only the ones it imports, and a file you already have is the same file"),
    },
  },
  async ({ slug, preset, detail = "full", shared = true }) => {
    const all0 = load(), m = find(all0, slug);
    if (!m) return text(`Unknown component "${clip(slug)}". Available: ${all0.map((c) => c.slug).join(", ")}`);
    // a preset by its own name only: "constructor" and the like are not presets
    const values = preset && m.presets && Object.hasOwn(m.presets, preset) ? m.presets[preset] : null;
    if (preset && !values) return text(`Unknown preset "${clip(preset)}". Presets: ${Object.keys(m.presets ?? {}).join(", ")}`);
    const props = Object.entries(values ?? {}).map(([k, v]) => (typeof v === "string" ? `${k}="${v}"` : `${k}={${v}}`));
    const themed = m.level !== "hero";
    const native = m.platform === "native";
    const snippet = usageSnippet(m, preset ? null : m.example, props);
    // `tier` (free | pro) stays in the answer: an agent sees which set a component belongs to. `checks` is for the
    // kit's own checker, not for building with the component, so it is left out.
    const { dir, base, demoProps, example, dataProps, checks, ...meta } = m;
    const all = withDeps(m), isShared = (p) => p.startsWith("_shared/");
    const sizes = (keep) => Object.fromEntries(Object.entries(all).filter(([p]) => keep(p)).map(([p, src]) => [p, `${(Buffer.byteLength(src) / 1024).toFixed(1)} KB`]));
    // 'reference' drops the source and the duplicate `controls` (they are in `props`); shared: false keeps the component's own files
    const files = detail === "reference"
      ? { filesOmitted: sizes(() => true), filesNote: "Source left out (detail: 'reference'). Call again without detail to get these files." }
      : shared ? { files: all }
      : { files: Object.fromEntries(Object.entries(all).filter(([p]) => !isShared(p))), sharedFilesOmitted: sizes(isShared), filesNote: "Shared files left out (shared: false). Each component needs only the ones it imports; a file you already have is the same file. Call without shared: false to get the ones you lack." };
    if (detail === "reference") delete meta.controls;
    return text({
      ...meta,
      props: [...m.controls.map(({ group, ...c }) => c), ...(dataProps ?? [])],
      install: m.platform === "native"
        ? "npx expo install react-native-reanimated react-native-worklets react-native-gesture-handler react-native-safe-area-context react-native-svg expo-haptics   # Reanimated 4: add 'react-native-worklets/plugin' to babel.config.js"
        : `npm i motion react react-dom${(m.dependencies ?? []).map((d) => " " + d).join("")}   # React 18 or 19, motion >= 11`,
      theming: native ? "Reads colours, radii and fonts from useTheme(); wrap the app in <NativeTheme preset mode> (mode follows the system when omitted)." : themed ? "Reads only --ts-* CSS variables. Wrap the app (or a section) in <Theme preset mode>, or set the variables yourself from get_design_tokens.themes." : "Hero component: art-directed, carries its own stage colours.",
      // the registry carries the free web components; a project takes them from there or from here, not both
      ...(!native && m.tier === "free" ? { route: "One route per project. These files import ./_shared. If the project already has Tweensmith components installed from the registry (their imports name @tweensmith/runtime), add this one from the registry too and do not copy these files in beside them: each route carries its own copy of Theme, and a component under the other route's Theme does not get its locale, direction, phrasebook or link settings." } : {}),
      ...files,
      usageSnippet: snippet,
      preview: existsSync(join(PREVIEWS, `${m.slug}-dark.png`)) ? "available via get_preview" : CAN_MAKE_PREVIEWS ? "none yet (run npm run previews)" : "none in this copy",
    });
  }
);

server.registerTool(
  "get_preview",
  {
    title: "Get preview",
    description: "A screenshot of a component at its default settings, so you can see what it looks like before choosing it.",
    inputSchema: { slug: z.string(), mode: z.enum(["dark", "light"]).optional().describe("Defaults to dark") },
  },
  async ({ slug, mode = "dark" }) => {
    // the file's name is built from a loaded component's own slug, never from what was sent
    const all = load(), m = find(all, slug);
    if (!m) return text(`Unknown component "${clip(slug)}". Available: ${all.map((c) => c.slug).join(", ")}`);
    const file = [join(PREVIEWS, `${m.slug}-${mode}.png`), join(PREVIEWS, `${m.slug}-dark.png`)].find(existsSync);
    if (!file) return text(CAN_MAKE_PREVIEWS
      ? `No preview for "${m.slug}" yet. Run \`npm run previews\` in the Tweensmith folder with the gallery running.`
      : `This copy has no preview of "${m.slug}". Its description, states and usage in get_component say what it looks like and does.`);
    return { content: [{ type: "image", data: readFileSync(file).toString("base64"), mimeType: "image/png" }, { type: "text", text: `${m.slug} (${file.endsWith("-light.png") ? "light" : "dark"})` }] };
  }
);

server.registerTool(
  "get_recipe",
  {
    title: "Get screen recipe",
    description: "Screen recipes: whole screens assembled only from library components, with layout, props and copy slots. Call without a slug to list recipes, each with its tier (free or pro) and the Pro components it needs; with a slug to get one, including summaries of the components it uses. A recipe's theme is the look it was drawn in: use the app's own preset and mode when it has them.",
    inputSchema: { slug: z.string().optional() },
  },
  async ({ slug }) => {
    const all = recipes(), comps = load();
    // a section names one component and may list more under `components` ("slug" or "slug (label)")
    const usedBy = (r) => [...new Set(r.sections.flatMap((s) => [s.component, ...Object.keys(s.components ?? {}).map((k) => k.replace(/\s*\(.*\)\s*$/, ""))]).filter(Boolean))];
    // which of a recipe's components are in the Pro set: a builder on the free Core sees it before starting
    const proOf = (r) => usedBy(r).filter((u) => comps.find((c) => c.slug === u)?.tier === "pro");
    if (!slug) return text(all.map((r) => ({ slug: r.slug, name: r.name, category: r.category, tier: r.tier, proComponents: proOf(r), description: r.description, platform: r.platform, intents: r.intents })));
    const r = all.find((x) => x.slug === slug);
    if (!r) return text(`Unknown recipe "${clip(slug)}". Recipes: ${all.map((x) => x.slug).join(", ") || "none"}`);
    const { slug: s0, name, platform, category, tier, description, ...restOfRecipe } = r;
    return text({ slug: s0, name, platform, category, tier, proComponents: proOf(r), description, ...restOfRecipe, components: usedBy(r).map((u) => { const m = comps.find((c) => c.slug === u); return m ? summary(m) : { slug: u, missing: true }; }) });
  }
);

server.registerTool(
  "get_design_tokens",
  { title: "Get design tokens", description: "Design tokens: type scale, radii, spacing, named motion springs, glass recipe, shadows, plus every theme preset (light and dark) as the exact --ts-* CSS variables. Use these whenever writing UI that is not a library component.", inputSchema: {} },
  async () => {
    const tokens = JSON.parse(read(join(ROOT, "tokens.json")));
    tokens.themes = Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, { label: t.label, dark: themeVars(k, "dark"), light: themeVars(k, "light") }]));
    return text(tokens);
  }
);

server.registerTool(
  "get_guidelines",
  { title: "Get guidelines", description: "The rules for building with Tweensmith: library-first workflow, theming, tuning components, hero placement, motion, accessibility and what never to do. Read before designing a screen.", inputSchema: {} },
  async () => text(read(join(ROOT, "guidelines.md")))
);

await server.connect(new StdioServerTransport());
