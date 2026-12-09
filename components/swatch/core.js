/**
 * Swatch's plain part: what can be said about a colour with no React and no DOM.
 *
 * This file is deliberately not marked "use client" and imports nothing, so it can be called anywhere JavaScript
 * runs: a React Server Component, a route handler, a worker, a build script. The component beside it (index.jsx,
 * a client file) uses the same functions and exports `colourOnly` again, so what a server lets into its database
 * and what the swatch will paint cannot drift apart.
 *
 *   import { colourOnly } from "./components/swatch/core.js";
 *   if (!colourOnly(body.labelColour)) return new Response("Not a colour", { status: 400 });
 */

// A colour goes into a style, and a server writes styles as text, so only what a colour can be made of is let
// through: letters, digits, # . , % / + - * ( ) and spaces, no function but the ones a colour is written with, no
// comment, and no keyword that means "whatever the parent has". `var(--brand)`, `oklch(70% .1 200 / .5)` and
// `color-mix(in srgb, red 40%, blue)` all pass; a semicolon, a url() or anything else is treated as no colour.
// It does not say the text IS a colour (`banana` passes, and so does a variable that holds something else): only a
// browser can, and the component asks it once the page is live.
const FUNCTIONS = new Set([
  "rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color", "color-mix", "light-dark", "contrast-color", "var",
  "calc", "min", "max", "clamp", "round", "abs", "sign", "mod", "rem", "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "pow", "sqrt", "hypot", "log", "exp",
]);
const WIDE = /^(?:inherit|initial|unset|revert|revert-layer)$/i;
const LONGEST = 200;   // no colour is longer, and a long text must not cost a render its time

/** The text if it holds only what a colour is written with, else "". Safe to write into a style on a server. */
export function colourOnly(value) {
  if (typeof value !== "string" || value.length > LONGEST || !/^[#\w\s.,%/+*()-]*$/.test(value)) return "";
  if (value.includes("/*") || value.includes("*/")) return "";
  for (const m of value.matchAll(/([\w-]+)\s*\(/g)) if (!FUNCTIONS.has(m[1].toLowerCase().replace(/^-/, ""))) return "";
  const text = value.trim();
  return WIDE.test(text) ? "" : text;
}

// rgb(), rgba() and color(srgb …), read exactly where they can be: what a browser reports for a painted colour,
// and what a person types. The two ways CSS writes them are each read strictly (commas all through, or spaces
// with a slash before the alpha), so text that only begins like a colour is not taken for one.
const NUM = "([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?%?)";
const RGB = new RegExp(`^rgba?\\(\\s*(?:${NUM}\\s*,\\s*${NUM}\\s*,\\s*${NUM}\\s*(?:,\\s*${NUM}\\s*)?|${NUM}\\s+${NUM}\\s+${NUM}\\s*(?:/\\s*${NUM}\\s*)?)\\)$`, "i");
const SRGB = new RegExp(`^color\\(\\s*srgb\\s+${NUM}\\s+${NUM}\\s+${NUM}\\s*(?:/\\s*${NUM}\\s*)?\\)$`, "i");
const ALPHA = new RegExp(`\\s*/\\s*${NUM}\\s*\\)$`);
const FOURTH = new RegExp(`^([a-z]+\\([^,()]+,[^,()]+,[^,()]+),\\s*${NUM}\\s*\\)$`, "i");
const byte = (n) => Math.round(Math.min(255, Math.max(0, n)));
const part = (t, whole) => (t.endsWith("%") ? (parseFloat(t) / 100) * 255 : parseFloat(t) * (255 / whole));
const alpha = (t) => (t === undefined ? 255 : byte(part(t, 1)));

/** `rgb(…)`, `rgba(…)` or `color(srgb …)` as [red, green, blue, alpha], each 0 to 255; null for any other text. */
export function channels(css) {
  if (typeof css !== "string" || css.length > LONGEST) return null;
  let m = RGB.exec(css), whole = 255;
  if (!m) { m = SRGB.exec(css); whole = 1; }
  if (!m) return null;
  const n = m.slice(1).filter((t) => t !== undefined);   // three numbers, or four with an alpha
  const out = [byte(part(n[0], whole)), byte(part(n[1], whole)), byte(part(n[2], whole)), alpha(n[3])];
  return out.some(Number.isNaN) ? null : out;
}

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/**
 * A colour that can be read from its text alone, as [red, green, blue, alpha]: a hex of three, four, six or eight
 * digits, `rgb(…)`, `rgba(…)` or `color(srgb …)`. null for everything else (a name, a variable, oklch()): only a
 * browser can say what those come to. The same answer on a server and in a browser.
 */
export function plainColour(css) {
  if (typeof css !== "string") return null;
  const t = css.trim();
  if (!HEX.test(t)) return channels(t);
  const d = t.length < 6 ? [...t.slice(1)].map((c) => c + c).join("") : t.slice(1);
  return [parseInt(d.slice(0, 2), 16), parseInt(d.slice(2, 4), 16), parseInt(d.slice(4, 6), 16), d.length === 8 ? parseInt(d.slice(6, 8), 16) : 255];
}

/**
 * A colour's text with its alpha taken off: [the solid colour, that alpha 0 to 255]. The alpha is a closing
 * `/ alpha`, or the fourth number of the comma form (`hsla(210, 50%, 40%, .1)`).
 */
export function solidOf(css) {
  const m = ALPHA.exec(css), a = m ? alpha(m[1]) : 255;
  if (m && !Number.isNaN(a)) return [css.slice(0, m.index) + ")", a];
  const f = css.length > LONGEST ? null : FOURTH.exec(css), b = f ? alpha(f[2]) : 255;
  return f && !Number.isNaN(b) ? [f[1] + ")", b] : [css, 255];
}

const two = (n) => n.toString(16).padStart(2, "0");
/** [red, green, blue, alpha] as hex: six digits, eight when it is not solid. */
export const hexOf = ([r, g, b, a = 255]) => "#" + two(r) + two(g) + two(b) + (a < 255 ? two(a) : "");

const lin = (n) => { const c = n / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/**
 * Whether black ink reads better than white on this colour. A colour that is not solid is laid over the ground it
 * will be seen on first (black for a dark page, white for a light one), because that is what the eye gets.
 * Black and white ink contrast equally at a luminance of about 0.18; the better of the two is never under 4.5:1.
 */
export function darkInkOn([r, g, b, a = 255], onDark = false) {
  const t = a / 255, ground = onDark ? 0 : 255;
  const over = (n) => n * t + ground * (1 - t);
  return 0.2126 * lin(over(r)) + 0.7152 * lin(over(g)) + 0.0722 * lin(over(b)) > 0.18;
}
