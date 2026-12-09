// Level audit: reads each web component's source signature and meta.json and reports which of the level-1
// ("Usable"), level-2 ("Consistent") and level-3 ("Complete") rules it can be seen to meet. Levels 1 and 2 are
// static: the script cannot tell whether a default is invented content, or whether a prop under another name
// means emphasis, so those are judged by hand. Level 3 adds what scripts/level3.mjs measured in a real browser
// (levels/level3.json): a component passes when that record is clean and still matches its source, and its
// meta.json says what the keyboard does and what a screen reader is told.
//   node scripts/level.mjs [componentsDir] [--level=2|3] [--json] [--only=slug,slug]
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const dir = resolve(args.find((a) => !a.startsWith("--")) ?? "components");
const asJson = args.includes("--json");
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const level = Number(args.find((a) => a.startsWith("--level="))?.slice(8) ?? 1);

// the destructured props of the exported component: [{ name, hasDefault }], plus whether it forwards a ref
function signature(src, name) {
  const fwd = src.search(new RegExp(`export const ${name} = forwardRef\\(\\s*function ${name}\\(`));
  const fn = src.search(new RegExp(`export (default )?function ${name}\\(`));
  const at = fwd >= 0 ? fwd : fn;
  if (at < 0) return null;
  const open = src.indexOf("(", src.indexOf(`function ${name}`, at)) + 1;
  const brace = src.indexOf("{", open);
  if (brace < 0 || src.slice(open, brace).trim() !== "") return { ref: fwd >= 0, props: [], bare: true };
  let depth = 0, i = brace, parts = [], cur = "", str = null;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (str) { cur += ch; if (ch === "\\") cur += src[++i]; else if (ch === str) str = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { str = ch; cur += ch; continue; }
    if (ch === "/" && src[i + 1] === "/") { while (src[i] !== "\n") i++; continue; }
    if (ch === "{" || ch === "[" || ch === "(") { depth++; if (depth > 1) cur += ch; continue; }
    if (ch === "}" || ch === "]" || ch === ")") { depth--; if (depth === 0) break; cur += ch; continue; }
    if (ch === "," && depth === 1) { parts.push(cur); cur = ""; continue; }
    cur += ch;
  }
  parts.push(cur);
  const props = parts.map((p) => p.trim()).filter(Boolean).map((p) => {
    if (p.startsWith("...")) return { name: p, rest: true };
    const m = p.match(/^["']?([\w$-]+)["']?\s*(?::\s*[\w$]+)?\s*(=)?/);
    return m ? { name: m[1], hasDefault: !!m[2] } : { name: p };
  });
  return { ref: fwd >= 0, props };
}

// components whose `open` only follows a value the app holds: nothing in them opens or closes it, so there is no
// `defaultOpen` to start from and no `onOpenChange` that could ever be called. A component says so itself in its
// meta.json, as "checks.openFollows": "<why>"; any listed here count too.
const OPEN_FOLLOWS = {};
// components with buttons inside them that a caller has no reason to disable as a whole
const NOT_DISABLEABLE = {
  "toast-stack": "a stack of messages; each toast's action is the caller's",
  "badge-counter": "a count on the caller's own element",
  "number-ticker": "a displayed number; only its demo has controls",
  breadcrumbs: "links; one crumb can be disabled through its item",
  "page-header": "a title, a line of context and slots; the buttons in its slots are the caller's own",
};

// ── Level 2 ("Consistent"): one name per idea, and no colour of the component's own ──────────────────────────
// Emphasis is `variant` and nothing else is; size is `size`, with `density` on data components.
const EMPHASIS = ["primary", "secondary", "tertiary", "ghost", "danger"];
const EMPHASIS_EXTRA = { button: ["danger-quiet"] };   // an outlined danger: still emphasis
const PART_EMPHASIS = new Set([...EMPHASIS, ...Object.values(EMPHASIS_EXTRA).flat()]);   // what a part's variant may hold: any component's emphasis
const SIZES = ["sm", "md", "lg"];
const DENSITIES = ["comfortable", "compact"];
const SIZE_WORDS = new Set([...SIZES, ...DENSITIES, "xs", "xl", "small", "medium", "large", "regular", "normal", "dense", "tiny", "big"]);
const SIZE_FLAGS = new Set(["compact", "dense", "small", "large", "condensed", "mini"]);

// Colour literals a component may keep, each with the reason. Everything else comes from a --ts-* variable
// (--ts-black and --ts-white are the theme's two fixed ends, for shadows, scrims and ink over a picture).
// Always allowed, so not listed: black and white inside a mask (there they are alpha, not colour).
// A component's own meta.json can list more under "checks.colourKept", each { at: "<regular expression>", why } or
// { within: ["<top-level name>", ...], why }; they are added to any listed here.
const COLOUR_KEPT = {
  avatar: [{ within: ["PORTRAIT_A", "PORTRAIT_B"], why: "the two demo portraits are drawn pictures, shown only under `demo`" }],
};
const keptFor = (m) => [...(COLOUR_KEPT[m.slug] ?? []), ...(m.checks?.colourKept ?? []).map((k) => (typeof k.at === "string" ? { ...k, at: new RegExp(k.at) } : k))];

// the values a prop takes, from its control (a select) and its dataProps type ("a" | "b")
function values(m, key) {
  const c = (m.controls ?? []).find((c) => c.key === key), d = (m.dataProps ?? []).find((p) => p.key === key);
  const out = new Set();
  if (c?.type === "select") for (const o of c.options ?? []) out.add(String(o !== null && typeof o === "object" ? o.value : o));
  // a literal inside a function's arguments or an object's members is not a value the prop itself takes
  const t = String(d?.type ?? "");
  if (!/=>|[{]/.test(t)) for (const x of t.matchAll(/"([^"]+)"/g)) out.add(x[1]);
  return { has: !!(c || d), list: [...out], control: c, data: d };
}

const COLOUR_FN = /\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch)\(\s*[\d.][^)]*\)/g;
const COLOUR_NAMED = /(?<=[:,(]\s*|["'`]|\b(?:solid|dashed|dotted|double|inset)\s+|(?:px|em|rem|%|\d)\s+)(?:white|black)(?=\s*(?:[),;}"'`!]|$)|\s+[\d$.-])/gm;
function colourLiterals(src, m) {
  // comments out, line structure kept
  const code = src.replace(/\/\*[\s\S]*?\*\//g, (s) => s.replace(/[^\n]/g, " ")).replace(/^[ \t]*\/\/.*$/gm, (s) => " ".repeat(s.length));
  const lines = code.split("\n"), found = [], kept = keptFor(m);
  // the top-level function or constant each line belongs to
  let name = "";
  const owner = lines.map((l) => (name = l.match(/^(?:export )?(?:async )?(?:function|const|let) (\w+)/)?.[1] ?? name));
  for (const re of [COLOUR_FN, COLOUR_NAMED]) for (const hit of code.matchAll(re)) {
    let i = hit.index;
    while (i > 0 && !";{}".includes(code[i - 1]) && hit.index - i < 600) i--;
    const n = code.slice(0, hit.index).split("\n").length, line = lines[n - 1];
    if (/mask/i.test(code.slice(i, hit.index)) || /<mask\b|[Mm]ask\w* = /.test(line) || /[Mm]ask\w* = /.test(lines[n - 2] ?? "")) continue;   // alpha, not colour
    if (kept.some((k) => (k.at ? k.at.test(line) : k.within.includes(owner[n - 1])))) continue;
    found.push(`${n}: ${hit[0].replace(/\s+/g, " ")}`);
  }
  return found.sort((a, b) => parseInt(a) - parseInt(b));
}

// ── Level 3 ("Complete"): states that can be forced, keyboard, screen reader, reduced motion, 390px, 44px ─────
// The same fingerprint scripts/level3.mjs writes: the source, and the parts of meta.json the frame renders from.
const fingerprint = (src, m) => createHash("sha1").update(src).update(JSON.stringify([m.states ?? [], m.demoProps ?? {}, m.previewProps ?? {}])).digest("hex").slice(0, 16);
const measuredPath = join(dir, "..", "levels", "level3.json");
const measured = existsSync(measuredPath) ? JSON.parse(readFileSync(measuredPath, "utf8")).components ?? {} : {};
const MEASURES = { errors: "console error", same: "state looks like default", unnamed: "control with no name", noFocusRing: "focus not shown", unreachable: "Tab cannot reach",
  lowContrast: "low contrast", wide: "wider than 390px", small: "touch target under 44px", reduced: "moves under reduced motion",
  restless: "still animating 3s after load" };
// Findings the measurement reports that are right as they are, each with the reason. `at` is matched against the
// finding's text. The kit's rule: nothing moves on its own, except a busy or live sign tied to a state the caller
// sets. A "still animating" allowance is written to match only when every animation it lists is that sign's own.
const MEASURE_KEPT = {
  loader: [{ measure: "restless", at: /^\d+ms after load: (?:ts-ld-[\w-]+ on [\w-]+(?:, |$))+$/,
    why: "a busy sign the caller shows while something loads: moving is what it is for; only its own spin, bloom, bars and hop are allowed" }],
  skeleton: [{ measure: "restless", at: /^\d+ms after load: (?:ts-skel-[\w-]+ on [\w-]+(?:, |$))+$/,
    why: "a busy sign the caller shows while content loads: its wave is allowed, nothing else" }],
  badge: [{ measure: "restless", at: /^\d+ms after load: (?:(?:(?:background-color|box-shadow|color|opacity|transform|script) on ts-bdg[\w-]*|ts-bdg-ping on ts-bdg__dot)(?:, |$))+$/,
    why: "the ping runs only on a dot the caller sets `pulse` on, and stops under reduced motion; the gallery's sample also moves one order to its next status every 2.8s while it is on screen" }],
  "number-ticker": [
    { measure: "restless", at: /^\d+ms after load: (?:(?:ts-ntb-ping on ts-ntb__dot|script on ts-ntb?__[\w-]+)(?:, |$))+$/,
      why: "the gallery's sample is a live ticker (its LIVE dot and new figures every few seconds, with Pause); a Number Ticker the caller does not change rests" },
    { measure: "lowContrast", at: /^1\.\d+ span\.ts-nt__rti\b/,
      why: "only the rolling line, and only under 2:1, which it reaches only mid-fade while the live sample rolls new text in; at rest the line reads 5.71:1 or more" },
  ],
};
// "keyboard" in meta.json is a list of { keys, does, when? }. `keys` uses the names KeyboardEvent.key gives, " / "
// between keys that do the same thing and "+" inside a chord: "Enter / Space", "Shift+Tab", "ArrowLeft / ArrowRight".
// "Character" stands for typing a letter or digit.
const KEY_NAMES = new Set(["Tab", "Enter", "Space", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Backspace", "Delete", "Character"]);
const KEY_MODS = new Set(["Shift", "Control", "Meta", "Alt"]);
const badKeys = (keys) => keys.split(" / ").filter((chord) => { const parts = chord.split("+"), last = parts.pop(); return !(KEY_NAMES.has(last) || /^[^\s+]$/.test(last)) || !parts.every((p) => KEY_MODS.has(p)); });

const rows = [];
for (const slug of readdirSync(dir).sort()) {
  if (slug.startsWith("_") || (only && !only.includes(slug))) continue;
  const metaPath = join(dir, slug, "meta.json");
  const srcPath = ["index.jsx", "index.tsx"].map((f) => join(dir, slug, f)).find(existsSync);
  if (!existsSync(metaPath) || !srcPath) continue;
  const m = JSON.parse(readFileSync(metaPath, "utf8"));
  const src = readFileSync(srcPath, "utf8");
  const sig = signature(src, m.export);
  if (!sig) { rows.push({ slug, error: "no signature" }); continue; }
  const names = new Set(sig.props.map((p) => p.name));
  const has = (n) => names.has(n);
  const controls = new Set((m.controls ?? []).map((c) => c.key));
  const data = new Set((m.dataProps ?? []).map((p) => p.key));
  const plumbing = new Set(["className", "style", "children", "forceState"]);
  const undocumented = sig.props.filter((p) => !p.rest && !controls.has(p.name) && !data.has(p.name) && !plumbing.has(p.name) && !p.name.startsWith("aria-")).map((p) => p.name);
  const interactive = /<button|<input|<textarea|<select|onClick=|onPointerDown=|role="(button|switch|slider|tab|menuitem|radio|checkbox)"/.test(src);
  // a `value` with neither `defaultValue` nor `onChange` is content to display (Progress, Number Ticker), not a value to edit
  const valued = has("defaultValue") || has("defaultChecked") || has("onChange") || has("checked");
  // a lone `defaultOpen` is a starting state (Accordion), not an open/close control; and a part that only follows a
  // value the app already holds has nothing of its own to open or close
  const opens = (has("open") || has("onOpenChange")) && !(slug in OPEN_FOLLOWS || m.checks?.openFollows);
  const checks = {
    ref: sig.ref,
    rest: sig.props.some((p) => p.rest) && has("className") && has("style"),
    documented: data.size > 0 && undocumented.length === 0,
    demo: !has("demo") || (m.demoProps?.demo === true && controls.has("demo")),
    hasDemo: has("demo"),
    controlled: (!valued || (has("value") || has("checked")) && (has("defaultValue") || has("defaultChecked")) && (has("onChange") || has("onValueChange") || has("onCheckedChange")))
      && (!opens || (has("open") && has("defaultOpen") && has("onOpenChange"))),
    disabled: !interactive || has("disabled") || slug in NOT_DISABLEABLE,
    children: has("children") && !data.has("children") ? false : true,
  };
  const core = ["ref", "rest", "documented", "demo", "controlled", "disabled", "children"];

  // level 2
  const v = values(m, "variant"), sz = values(m, "size"), dn = values(m, "density");
  const emphasis = new Set([...EMPHASIS, ...(EMPHASIS_EXTRA[slug] ?? [])]);
  const stray = [];   // the same idea under another name
  for (const key of new Set([...controls, ...data])) {
    if (["variant", "size", "density"].includes(key)) continue;
    const o = values(m, key);
    // `confirmVariant`: the variant of a part the component draws with another component (Modal's confirm Button).
    // It says "variant" in its name, so it is the same word, not a second one; its values must still be emphasis.
    if (/^[a-z][A-Za-z]*Variant$/.test(key)) {
      if (o.list.length && !o.list.every((x) => PART_EMPHASIS.has(x))) stray.push(`${key} (a part's variant with a value that is not emphasis)`);
      continue;
    }
    if (o.list.filter((x) => EMPHASIS.includes(x)).length >= 2) stray.push(`${key} (emphasis)`);
    else if (o.list.length >= 2 && o.list.every((x) => SIZE_WORDS.has(x))) stray.push(`${key} (size)`);
    else if (SIZE_FLAGS.has(key)) stray.push(`${key} (size)`);
  }
  const hero = m.level === "hero";   // a showpiece is its own stage and carries its own colours
  const colours = hero ? [] : colourLiterals(src, { ...m, slug });
  const two = {
    variant: !(v.has || has("variant")) || (v.list.length > 0 && v.list.every((x) => emphasis.has(x))),
    size: !(sz.has || has("size")) || (sz.list.length > 0 && sz.list.every((x) => SIZES.includes(x))),
    density: !(dn.has || has("density")) || (dn.list.length > 0 && dn.list.every((x) => DENSITIES.includes(x))),
    names: stray.length === 0,
    colour: colours.length === 0,
  };
  const pass = core.every((k) => checks[k]);

  // level 3
  const rec = measured[slug];
  const stale = !!rec && rec.fingerprint !== fingerprint(src, m);
  const faults = {};
  if (rec) for (const k of Object.keys(MEASURES)) {
    const left = (rec[k] ?? []).filter((f) => !(MEASURE_KEPT[slug] ?? []).some((x) => x.measure === k && x.at.test(f)));
    if (left.length) faults[k] = left;
  }
  const moves = /\bmotion\.|<motion\.|animation:|transition:|animate\(/.test(src);
  const kb = m.keyboard, kbRows = Array.isArray(kb) && kb.every((k) => k && typeof k.keys === "string" && k.keys.trim() && typeof k.does === "string" && k.does.trim());
  const keyNames = kbRows ? kb.flatMap((k) => badKeys(k.keys)) : [];
  const three = {
    // what the keyboard does, key by key; an empty list says the component takes no keys, which only a component
    // with nothing to operate may say
    keyboard: kbRows && keyNames.length === 0 && (kb.length > 0 || !interactive),
    screenReader: typeof m.screenReader === "string" && m.screenReader.trim().length > 0,
    reduced: !moves || /useReducedMotion|prefers-reduced-motion/.test(src),
    measured: !!rec && !stale,
    clean: !!rec && Object.keys(faults).length === 0,
  };
  rows.push({ slug, tier: m.tier, platform: m.platform ?? "web", pass, ...checks, undocumented, dataProps: data.size, props: sig.props.length,
    level3: { pass: false, ...three, stale, faults, keyNames, keyboardEmpty: kbRows && kb.length === 0 && interactive },
    level2: { pass: pass && Object.values(two).every(Boolean), ...two, hero, variantValues: v.list, sizeValues: sz.has || has("size") ? (sz.list.length ? sz.list : [sz.control?.type ?? sz.data?.type ?? "undocumented"]) : [], densityValues: dn.list, stray, colours } });
}

for (const r of rows) if (r.level3) r.level3.pass = !!r.level2?.pass && ["keyboard", "screenReader", "reduced", "measured", "clean"].every((k) => r.level3[k]);

if (asJson) console.log(JSON.stringify(rows, null, 1));
else if (level === 3) {
  const mark = (b) => (b ? "." : "X");
  const m3kb = (r) => (r.level3.keyboardEmpty ? '"keyboard" is empty but the component has controls' : 'no "keyboard" in meta.json');
  console.log("slug".padEnd(22) + "L2 keys reader reduced measured clean  what fails");
  for (const r of rows) {
    if (r.error) { console.log(r.slug.padEnd(22) + r.error); continue; }
    const t = r.level3, why = [];
    if (!r.level2.pass) why.push("level 2");
    if (!t.keyboard) why.push(t.keyNames.length ? `"keyboard" names a key it should not: ${t.keyNames.join(", ")}` : m3kb(r));
    if (!t.screenReader) why.push('no "screenReader" in meta.json');
    if (!t.reduced) why.push("animates with no reduced-motion path");
    if (t.stale) why.push("changed since it was measured");
    else if (!t.measured) why.push("not measured");
    for (const [k, list] of Object.entries(t.faults)) why.push(`${list.length} ${MEASURES[k]}`);
    const m3 = t.measured ? mark(t.clean) : "-";
    console.log(r.slug.padEnd(22) + ` ${mark(r.level2.pass)}   ${mark(t.keyboard)}     ${mark(t.screenReader)}       ${mark(t.reduced)}        ${t.stale ? "X" : t.measured ? "." : "-"}       ${m3}    ${why.join("; ")}`);
  }
  const free = rows.filter((r) => r.tier === "free" && r.platform !== "native");
  console.log(`\n${rows.length} components · ${rows.filter((r) => r.level3?.pass).length} pass level 3 · of the ${free.length} free web components, ${free.filter((r) => r.level3?.pass).length} pass (. pass, X fail, - not measured: node scripts/level3.mjs)`);
  if (only?.length) for (const r of rows) for (const [k, list] of Object.entries(r.level3?.faults ?? {})) for (const f of list) console.log(`  ${r.slug}: ${MEASURES[k]}: ${f}`);
}
else if (level === 2) {
  const mark = (b) => (b ? "." : "X");
  console.log("slug".padEnd(22) + "L1 var size dens names colour  what fails");
  for (const r of rows) {
    if (r.error) { console.log(r.slug.padEnd(22) + r.error); continue; }
    const t = r.level2, why = [];
    if (!t.variant) why.push(`variant = ${t.variantValues.join(" | ") || "undocumented"}`);
    if (!t.size) why.push(`size = ${t.sizeValues.join(" | ")}`);
    if (!t.density) why.push(`density = ${t.densityValues.join(" | ") || "undocumented"}`);
    if (!t.names) why.push(t.stray.join(", "));
    if (!t.colour) why.push(`${t.colours.length} colour${t.colours.length > 1 ? "s" : ""} (line ${[...new Set(t.colours.map((c) => parseInt(c)))].slice(0, 6).join(", ")}${new Set(t.colours.map((c) => parseInt(c))).size > 6 ? ", …" : ""})`);
    console.log(r.slug.padEnd(22) + ` ${mark(r.pass)}  ${mark(t.variant)}   ${mark(t.size)}    ${mark(t.density)}    ${mark(t.names)}     ${t.hero ? "-" : mark(t.colour)}     ${why.join("; ")}`);
  }
  const ok = rows.filter((r) => r.level2?.pass).length;
  console.log(`\n${rows.length} components · ${ok} pass the level-2 rules a script can see (. pass, X fail, - a showpiece keeps its own colours)`);
  if (only?.length === 1) for (const c of rows[0]?.level2?.colours ?? []) console.log("  " + c);
}
else {
  const mark = (b) => (b ? "." : "X");
  console.log("slug".padEnd(22) + "ref rest docs demo ctrl dis  undocumented props");
  for (const r of rows) {
    if (r.error) { console.log(r.slug.padEnd(22) + r.error); continue; }
    console.log(r.slug.padEnd(22) + ` ${mark(r.ref)}   ${mark(r.rest)}    ${mark(r.documented)}    ${r.hasDemo ? mark(r.demo) : "-"}    ${mark(r.controlled)}    ${mark(r.disabled)}   ${r.undocumented.join(", ")}`);
  }
  const ok = rows.filter((r) => r.pass).length;
  console.log(`\n${rows.length} components · ${ok} pass the level-1 rules a script can see (. pass, X fail, - no demo prop)`);
  console.log(`${rows.filter((r) => r.level2?.pass).length} of them also pass level 2 (node scripts/level.mjs --level=2)`);
}
