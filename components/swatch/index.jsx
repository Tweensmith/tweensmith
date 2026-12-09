"use client";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { motion, animate, useMotionValue } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, usePhrases } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";
import { colourOnly, channels, plainColour, solidOf, hexOf, darkInkOn } from "./core.js";

// the named springs: the chip dips on snappy, the check lands on settle
const SNAPPY = { type: "spring", stiffness: 420, damping: 34 };
const SETTLE = { type: "spring", stiffness: 220, damping: 24 };
const STILL = { duration: 0 };
// Every word it says, in English; read through usePhrases, so `labels` or a Theme's Phrasebook can replace any.
// copyThis is the button's name ({copy} is the word above, {what} the name and the value); copiedValue is said after
// a copy ({copied} is the word above, {value} what was copied). Both are built from the single words, so a caller
// that gives only copy, copied and failed (as the kit's own colour pieces do) still has whole sentences.
const WORDS = { copy: "Copy", copyThis: "{copy} {what}", copied: "Copied", copiedValue: "{copied} {value}", failed: "Copy failed" };

// The plain part (the guard on what may be written into a style, and the colour arithmetic) lives in core.js, a
// file with no "use client", so a server can call the same guard on a colour before it stores it.
export { colourOnly };

// What a CSS colour comes to: its hex and its four channels. The browser has already worked the colour out for the
// painted chip, so variables, named colours and color-mix() need no colour maths here. Its answer is usually rgb()
// or color(srgb …), read exactly; any other form (a wide-gamut colour) is painted solid on one pixel and read
// back, with its alpha taken from the text, since a canvas keeps a clear colour only roughly. A fully clear
// answer is null unless `clear` is asked for: it is also what a browser gives for no colour at all. Answers are
// kept by text.
let pixel = null;
const SEEN = new Map();
export function comesTo(css, clear = false) {
  if (!css || typeof css !== "string") return null;
  let c = SEEN.get(css);
  if (c === undefined) {
    c = channels(css);
    if (!c) {
      try {
        const [solid, a] = solidOf(css);
        pixel ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        pixel.canvas.width = 1; pixel.canvas.height = 1;   // setting the size clears it
        // a text the canvas cannot read leaves the fill as it was. It is asked over two different fills, since
        // one of them could be the very colour the text means (a canvas starts on the darkest one)
        const reads = (under) => { pixel.fillStyle = under; pixel.fillStyle = solid; return pixel.fillStyle !== under; };
        if (reads(hexOf([1, 2, 3])) || reads(hexOf([3, 2, 1]))) {
          pixel.fillRect(0, 0, 1, 1);
          const d = pixel.getImageData(0, 0, 1, 1).data;
          c = [d[0], d[1], d[2], a === 255 ? d[3] : a];
        }
      } catch { c = null; }   // no canvas (a test environment): the value is shown as written
    }
    if (SEEN.size > 400) SEEN.clear();
    SEEN.set(css, c ?? null);
  }
  return c && (clear || c[3] > 0) ? { hex: hexOf(c), rgba: c } : null;
}

// What a text someone typed or pasted means as a colour: { hex, rgba }, or null when it is not one. A hex, rgb()
// and the like are read from the text alone, the same on a server; with `browser` on, anything else a browser
// calls a colour (a name, hsl(), oklch()) is asked of it. A variable and currentColor are refused: they have no
// colour until they are somewhere on a page.
export function readColour(text, browser = true) {
  const t = typeof text === "string" ? text.trim() : "";
  if (!t) return null;
  // (the stylesheet text below is also called CSS in this file)
  const ask = browser && typeof globalThis.CSS?.supports === "function";
  if (ask && !globalThis.CSS.supports("color", t)) return null;
  const plain = plainColour(t);
  if (plain) return { hex: hexOf(plain), rgba: plain };
  if (!ask || !colourOnly(t) || /var\s*\(|currentcolor/i.test(t)) return null;
  return comesTo(t, true);
}

// A chip whose colour only the page can give (a variable, a colour's name) has to hear when that colour changes
// with no render of its own: the Theme above changing its variables (a change of mode), the page's own root
// taking a class or an attribute (how most apps switch mode), or the system's colour scheme turning. One observer
// per Theme, one for the page's root and one listener for the system are shared by all of them.
const HOSTS = new Map();   // a Theme's element → { mo, readers }
const READERS = new Set();
let scheme = null, rootWatch = null;
const tellAll = () => READERS.forEach((f) => f());
function watch(host, read) {
  READERS.add(read);
  if (!scheme && typeof matchMedia === "function") { scheme = matchMedia("(prefers-color-scheme: dark)"); scheme.addEventListener?.("change", tellAll); }
  if (!rootWatch && typeof MutationObserver !== "undefined") {
    rootWatch = new MutationObserver(tellAll);
    rootWatch.observe(document.documentElement, { attributes: true });
    if (document.body) rootWatch.observe(document.body, { attributes: true });
  }
  let w = host ? HOSTS.get(host) : null;
  if (host && !w && typeof MutationObserver !== "undefined") {
    w = { readers: new Set(), mo: null };
    w.mo = new MutationObserver(() => w.readers.forEach((f) => f()));
    w.mo.observe(host, { attributes: true, attributeFilter: ["style", "class", "data-ts-mode"] });
    HOSTS.set(host, w);
  }
  w?.readers.add(read);
  return () => {
    READERS.delete(read);
    if (!READERS.size) {
      if (scheme) { scheme.removeEventListener?.("change", tellAll); scheme = null; }
      if (rootWatch) { rootWatch.disconnect(); rootWatch = null; }
    }
    if (w) { w.readers.delete(read); if (!w.readers.size) { w.mo.disconnect(); HOSTS.delete(host); } }
  };
}

// What is known about a painted colour: { hex, lightInk, bad }. A solid colour that can be read from its text (a
// hex, rgb()) is known at once, the same on a server, and the page is never asked. For anything else the browser
// is asked whether the text is a colour at all (cheap, asked for every chip) and, when `needs` is on, what the
// painted element comes to and which ink reads on it; that is read before the frame is painted, after every
// render and whenever the colours above change. `fill` is a ref to the element the colour is painted on as its
// background-color. Shared with the kit's other colour pieces.
const NOTHING = { hex: null, lightInk: null, bad: false };   // what is known before the page is asked
export function usePainted(fill, colour, needs = true) {
  const known = useMemo(() => {
    const c = plainColour(colour);
    return c && c[3] === 255 ? { hex: hexOf(c), lightInk: !darkInkOn(c), bad: false } : null;
  }, [colour]);
  const [seen, setSeen] = useState(NOTHING);
  const look = useRef(null);
  look.current = () => {
    const el = fill.current;
    if (known || !el) return;
    const ask = globalThis.CSS?.supports;   // (the stylesheet text below is also called CSS in this file)
    const bad = !!colour && !plainColour(colour) && typeof ask === "function" && !globalThis.CSS.supports("color", colour);
    const hit = needs && colour && !bad ? comesTo(getComputedStyle(el).backgroundColor) : null;
    const host = hit ? el.closest("[data-ts-mode]") : null;
    const onDark = host ? host.getAttribute("data-ts-mode") !== "light" : typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
    const now = { hex: hit ? hit.hex : null, lightInk: hit ? !darkInkOn(hit.rgba, onDark) : null, bad };
    setSeen((was) => (was.hex === now.hex && was.lightInk === now.lightInk && was.bad === now.bad ? was : now));
  };
  // after every render (a parent may have changed a variable above), before the frame is painted, …
  useIsoLayoutEffect(() => { look.current(); });
  // … and when the colours above change with no render of this chip
  const asks = needs && !known;
  useEffect(() => {
    const el = fill.current;
    if (!asks || !el) return;
    const read = () => look.current();
    const off = watch(el.closest("[data-ts-mode]"), read);
    el.addEventListener("transitionend", read);   // a page that forces a fade on everything: read where it ends
    return () => { off(); el.removeEventListener("transitionend", read); };
  }, [asks, fill]);
  return known ?? seen;
}

// the async Clipboard API, then the old execCommand path (works on http:// and in some embedded webviews)
async function writeClipboard(text) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
      const active = document.activeElement;
      document.body.appendChild(ta);
      ta.select();
      const ok = !!(document.execCommand && document.execCommand("copy"));
      ta.remove();
      active?.focus?.({ preventScroll: true });
      return ok;
    } catch { return false; }
  }
}

// The names without the library's prefix (--sw-*) are the component's own working values, not for callers.
const CSS = `
.ts-swatch{--sw-d:24px;--sw-w:88px;--sw-fs:13px;--sw-ds:12px;--sw-gap:var(--ts-swatch-gap,10px);
  box-sizing:border-box;position:relative;display:inline-flex;align-items:center;gap:var(--sw-gap);min-width:0;max-width:100%;margin:0;padding:0;border:0;background:none;
  font:inherit;font-family:var(--ts-font);line-height:1.3;letter-spacing:normal;text-transform:none;text-align:start;vertical-align:middle;color:var(--ts-swatch-ink,var(--ts-ink));-webkit-tap-highlight-color:transparent}
.ts-swatch[data-size=sm]{--sw-d:16px;--sw-w:64px;--sw-fs:12px;--sw-ds:11px;--sw-gap:var(--ts-swatch-gap,8px)}
.ts-swatch[data-size=lg]{--sw-d:40px;--sw-w:120px;--sw-fs:14px;--sw-gap:var(--ts-swatch-gap,12px)}
/* the chip: a checker shows through a colour that is not solid, and through no colour at all */
.ts-swatch__chip{position:relative;flex:none;width:calc(var(--sw-d) * var(--ts-size,1));height:calc(var(--sw-d) * var(--ts-size,1));overflow:hidden;
  border-radius:var(--ts-swatch-chip-radius,min(var(--ts-radius-sm),30%));
  background:repeating-conic-gradient(color-mix(in srgb,var(--ts-ink) 16%,transparent) 0 25%,transparent 0 50%) 0 0/8px 8px}
/* its own edge keeps a colour close to the surface visible */
.ts-swatch__fill{position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--ts-swatch-chip-line,color-mix(in srgb,var(--ts-ink) 16%,transparent))}
/* the colour is never eased: a page that fades its colours on a mode change would have the hex read mid-fade */
.ts-swatch .ts-swatch__fill{transition:none}
.ts-swatch__chip,.ts-swatch__fill{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ts-swatch[data-shape=circle] .ts-swatch__chip{border-radius:50%}
.ts-swatch__mark{position:absolute;inset:0;display:grid;place-items:center;color:var(--ts-black)}
.ts-swatch__mark[data-on=dark]{color:var(--ts-white)}
.ts-swatch__mark[data-on=clear]{color:var(--ts-ink)}
/* not known yet (a variable, on a server's page): the page's ink with the page's ground around it reads on anything */
.ts-swatch__mark[data-on=clear] svg{filter:drop-shadow(0 0 1px var(--ts-bg)) drop-shadow(0 0 1px var(--ts-bg))}
.ts-swatch__mark svg{width:62%;height:62%;max-width:20px;max-height:20px}
.ts-swatch__text{display:flex;align-items:baseline;gap:8px;min-width:0}
.ts-swatch__name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc(var(--sw-fs) * var(--ts-size,1));font-weight:500;letter-spacing:-.005em}
/* a value is read left to right in any page */
.ts-swatch__detail{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--ts-font-mono,ui-monospace,monospace);font-size:calc(var(--sw-ds) * var(--ts-size,1));
  color:var(--ts-swatch-detail-ink,var(--ts-ink2));direction:ltr;unicode-bidi:isolate;transition:color .15s}
.ts-swatch[data-size=lg] .ts-swatch__text,.ts-swatch[data-layout=stacked] .ts-swatch__text{flex-direction:column;align-items:stretch;gap:2px}
/* stacked: a tile with the words under it, as on a paint card */
.ts-swatch[data-layout=stacked]{flex-direction:column;align-items:stretch;gap:var(--ts-swatch-gap,8px);width:var(--ts-swatch-width,calc(var(--sw-w) * var(--ts-size,1)))}
.ts-swatch[data-layout=stacked] .ts-swatch__chip{width:100%;height:calc(var(--sw-w) * .62 * var(--ts-size,1));border-radius:var(--ts-swatch-chip-radius,var(--ts-radius-md))}
.ts-swatch[data-layout=stacked][data-shape=circle] .ts-swatch__chip{height:auto;aspect-ratio:1;border-radius:50%}
/* press to copy: the whole swatch is one button */
.ts-swatch[data-copy]{appearance:none;-webkit-appearance:none;cursor:pointer}
.ts-swatch:where([data-copy]){border-radius:var(--ts-radius-sm)}
.ts-swatch[data-copy]:not(:disabled):hover .ts-swatch__detail,.ts-swatch[data-force=hover] .ts-swatch__detail,.ts-swatch[data-success] .ts-swatch__detail{color:var(--ts-swatch-ink,var(--ts-ink))}
.ts-swatch[data-copy]:focus-visible,.ts-swatch[data-force=focus]{outline:2px solid var(--ts-focus);outline-offset:4px}
.ts-swatch[data-copy]:disabled{cursor:not-allowed}
.ts-swatch[data-disabled]{opacity:.5}
/* touch: the button itself is 44px, and a chip with no words sits in the middle of it */
@media (max-width:640px),(pointer:coarse){.ts-swatch[data-copy]{min-width:44px;min-height:44px}.ts-swatch[data-copy]:not(:has(.ts-swatch__text)){justify-content:center}}
/* forced colours repaint everything; a swatch has to stay the colour it shows */
@media (forced-colors:active){.ts-swatch__chip,.ts-swatch__fill{forced-color-adjust:none}.ts-swatch__chip{outline:1px solid CanvasText;outline-offset:-1px}}
.ts-swatch-demo{display:flex;flex-wrap:wrap;align-items:flex-start;gap:18px 22px;max-width:520px}
`;
registerStyles("ts-swatch", CSS);

const on = (v) => (v ? "" : undefined);
// sample content (demo only): the theme's own colours, so they follow the preset and the mode
const DEMO = [["Accent", "var(--ts-accent)"], ["Ink", "var(--ts-ink)"], ["Surface", "var(--ts-surface2)"], ["Danger", "var(--ts-danger)"], ["Success", "var(--ts-success)"], ["Warning", "var(--ts-warning)"]];

/**
 * Swatch — one colour shown as a chip, with its name and its value beside or under it.
 * `value` is a CSS colour: a hex, rgb(), oklch(), a named colour, or a variable such as var(--ts-accent).
 * `detail` chooses what is printed after the name: the value as written, what it comes to as hex (read from the
 * page, so a variable prints its colour in the current theme and mode), or nothing.
 * The chip keeps an edge of its own, so white on a white card is still seen, and a colour that is not solid shows
 * a checker through it. What is not a colour shows the checker alone, prints nothing and cannot be copied.
 * Signature: with `copy` the whole swatch is one button; a press copies what is printed, the chip dips and a
 * check lands on it in ink that reads on that colour, and "Copied" with the value is said to a screen reader.
 * It adds no space around itself. The ref goes to the root (a span, or the button with `copy`).
 * `colourOnly(text)`, the guard on what may be written into a style, is exported for a server to call too.
 */
export const Swatch = forwardRef(function Swatch({
  value = "",
  name = "",
  detail = "value",
  layout = "inline",
  size = "md",
  shape = "rounded",
  copy = false,
  disabled = false,
  labels,
  onCopy,
  demo = false,
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-swatch", CSS);
  const reduce = useReducedMotion();
  const colour = colourOnly(value);
  const needs = detail === "hex" || copy;   // only these use what the colour comes to
  const fill = useRef(null);
  const [status, setStatus] = useState("idle");
  const [said, setSaid] = useState("");
  const timer = useRef(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const seen = usePainted(fill, colour, needs);
  const dip = useMotionValue(1);   // the chip's scale: set down and let go on a copy, so a re-render cannot restart it
  const say = usePhrases("swatch", WORDS, labels);
  useEffect(() => { alive.current = true; return () => { alive.current = false; clearTimeout(timer.current); }; }, []);

  if (demo && !value) {
    return (
      <>{sheetTag}<div ref={ref} className={"ts-swatch-demo" + (className ? " " + className : "")} style={style} {...rest}>
        {DEMO.map(([n, v]) => <DemoSwatch key={n} name={n} value={v} detail={detail} layout={layout} size={size} shape={shape} copy={copy} disabled={disabled} labels={labels} onCopy={onCopy} forceState={forceState} />)}
      </div></>
    );
  }

  const empty = !colour || seen.bad || forceState === "empty";   // no colour to show: the checker alone, nothing printed, nothing to copy
  const printed = empty || detail === "none" ? "" : detail === "hex" && seen.hex ? seen.hex : colour;
  const toCopy = empty ? "" : printed || colour;
  const isDisabled = disabled || forceState === "disabled";
  const state = forceState === "success" || forceState === "error" ? forceState : status;
  const sized = size === "sm" || size === "lg" ? size : undefined;   // md is the default: no attribute
  const bare = !name && !printed;   // a chip with no words needs a name of its own
  const what = [name, toCopy].filter(Boolean).join(", ");

  const press = async (e) => {
    rest.onClick?.(e);
    if (e.defaultPrevented || isDisabled || busy.current || !toCopy) return;
    const copied = toCopy;
    busy.current = true;
    clearTimeout(timer.current);
    const ok = await writeClipboard(copied);
    busy.current = false;
    if (ok) onCopy?.(copied);   // told even when the press closed whatever held the swatch
    if (!alive.current) return;
    setStatus(ok ? "success" : "error");
    // what was copied, not what is printed now; a second copy of the same text still changes the words, so it is said again
    setSaid((was) => { const now = ok ? say("copiedValue", { copied: say("copied"), value: copied }) : say("failed"); return was === now ? now + " " : now; });
    if (ok && !reduce) { dip.jump(0.9); animate(dip, 1, SNAPPY); }
    timer.current = setTimeout(() => { setStatus("idle"); setSaid(""); }, ok ? 1600 : 3200);
  };

  const inner = (
    <>
      <motion.span className="ts-swatch__chip" aria-hidden style={{ scale: dip }}>
        <span ref={fill} className="ts-swatch__fill" style={empty ? undefined : { backgroundColor: colour }} />
        {copy && (
          <motion.span className="ts-swatch__mark" data-on={empty || seen.lightInk == null ? "clear" : seen.lightInk ? "dark" : undefined} initial={false}
            animate={{ opacity: state === "idle" ? 0 : 1, scale: state === "idle" ? 0.4 : 1 }} transition={reduce ? STILL : SETTLE}>
            <Icon name={state === "error" ? "x" : "check"} stroke={2.4} />
          </motion.span>
        )}
      </motion.span>
      {!bare && (
        <span className="ts-swatch__text">
          {name && <span className="ts-swatch__name">{name}</span>}
          {printed && <span className="ts-swatch__detail">{printed}</span>}
        </span>
      )}
    </>
  );
  const shared = {
    className: "ts-swatch" + (className ? " " + className : ""),
    "data-size": sized,
    "data-layout": layout === "stacked" ? "stacked" : undefined,
    "data-shape": shape === "circle" ? "circle" : undefined,
    "data-empty": on(empty),
    "data-disabled": on(isDisabled),
    "data-success": on(state === "success"),
    "data-error": on(state === "error"),
    style,
  };
  if (!copy) {
    // a name of your own, or a chip with no words, makes it one image with that name; otherwise it is its text
    const label = rest["aria-label"] ?? (bare && !empty ? colour : undefined);
    return <>{sheetTag}<span {...rest} ref={ref} {...shared} role={rest.role ?? (label ? "img" : undefined)} aria-label={label}>{inner}</span></>;
  }
  return (
    <>{sheetTag}<button {...rest} ref={ref} type="button" {...shared} data-copy="" data-force={forceState === "hover" || forceState === "focus" ? forceState : undefined}
      aria-label={rest["aria-label"] ?? (what ? String(say("copyThis", { copy: say("copy"), what })).trim() : say("copy"))} title={rest.title ?? say("copy")} disabled={isDisabled || !toCopy} onClick={press}>
      {inner}
    </button><span className="ts-sr ts-swatch__say" role="status">{said}</span></>
  );
});

// The sample's own swatches. Inside the component its name means the inner function, which React 18 would call
// with its old context object where the ref goes; out here it means the component, ref and all.
function DemoSwatch(props) { return <Swatch {...props} />; }
