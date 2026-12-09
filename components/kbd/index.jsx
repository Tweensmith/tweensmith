"use client";
import { Fragment, forwardRef, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { animate } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, usePhrases, flag } from "../_shared/theme.jsx";

// Every word Kbd writes, read through usePhrases("kbd", WORDS, labels). A key's spoken name is under the key's own
// name (labels.meta, labels["/"]), so an app's `labels` or a Phrasebook entry for that name serves every platform.
// A name that differs by platform has a form for Apple platforms (…Mac), Linux (…Linux) and every other (…Other).
// The copy… entries are what a selection copies off Apple platforms (a German page may copy "Strg+C"); on Apple
// platforms a selection copies the glyphs.
const WORDS = {
  then: "then",
  metaMac: "Command", metaLinux: "Super", metaOther: "Windows", ctrl: "Control", altMac: "Option", altOther: "Alt",
  shift: "Shift", enterMac: "Return", enterOther: "Enter", backspaceMac: "Delete", backspaceOther: "Backspace",
  deleteMac: "Forward Delete", deleteOther: "Delete", escape: "Escape", tab: "Tab", space: "Space", capslock: "Caps Lock",
  up: "Up Arrow", down: "Down Arrow", left: "Left Arrow", right: "Right Arrow", home: "Home", end: "End", pageup: "Page Up", pagedown: "Page Down",
  "/": "Slash", "\\": "Backslash", "?": "Question Mark", ",": "Comma", ".": "Period", ";": "Semicolon", "'": "Apostrophe", "`": "Backtick",
  "[": "Left Bracket", "]": "Right Bracket", "-": "Minus", "=": "Equals", "+": "Plus", "!": "Exclamation Mark", "@": "At", "#": "Hash",
  copyMetaLinux: "Super", copyMetaOther: "Win", copyCtrl: "Ctrl", copyAlt: "Alt", copyShift: "Shift", copyEnter: "Enter",
  copyBackspace: "Backspace", copyDelete: "Del", copyEscape: "Esc", copyTab: "Tab", copySpace: "Space", copyCapslock: "CapsLock",
  copyUp: "Up", copyDown: "Down", copyLeft: "Left", copyRight: "Right", copyHome: "Home", copyEnd: "End", copyPageup: "PgUp", copyPagedown: "PgDn",
};
const PF_WORD = { mac: "Mac", windows: "Windows", linux: "Linux" };

/**
 * Kbd — a keyboard shortcut shown in text: one key, a combination held together, or a sequence pressed one key
 * after another. It is the shortcut itself, not a picture of keys:
 *
 * Written once, right for the reader. `keys="mod+k"` draws ⌘ K on Apple platforms and Ctrl K elsewhere; `alt` is
 * ⌥ (Option) there and Alt elsewhere; the modifiers are put in the platform's own order. Every other key has one
 * settled glyph. The platform is read once per page. On a server, and in the render that hydrates its HTML, the
 * platform is unknown: a key that depends on it is drawn as an empty face as wide as its widest form ("Ctrl"), and
 * the platform is read in a layout effect right after hydration, whose update React commits before the browser
 * paints. A page rendered in the browser only is right from its first render.
 *
 * Combinations and sequences look different. A combination ("mod+shift+p") is one flat face with the keys inside it,
 * split by hairlines; a sequence ("g i", a space between steps) is separate faces with a short wire between them.
 *
 * Said properly. The glyphs are drawn by CSS and hidden from assistive technology; a screen reader gets the keys'
 * names ("Command K", "Control Shift P", "G then I"). The markup is nested <kbd>, one per key, and copying a
 * selection gives the platform's own text ("⌘⇧P", "Ctrl+Shift+P", "G then I").
 *
 * It can listen (`listen`). Every listening Kbd on a page shares one keydown and one keyup listener on the document
 * (and one blur listener on the window), attached while at least one is listening. A key lights the moment it is
 * held (a flat accent fill, no movement) and unlights when it is let go. A completed shortcut calls `onMatch` and
 * gives one confirming motion: a hairline ring leaves the face on the named spring and fades. In a sequence the
 * wire after a finished step lights and drains over `sequenceMs`, the time left to press the next key; the one
 * timer is cleared on the next key, on a match, on a reset, on blur and on unmount. Lighting writes data
 * attributes on the keys directly: no React render per key, and nothing runs while no key is down.
 */

// ── the kit's named springs (tokens.json → motion.springs), taken in this one place ──────────────────────────────
const SPRINGS = { snappy: [420, 34], settle: [220, 24], soft: [120, 18], entrance: [90, 16], playful: [90, 9] };
const springOf = (name) => { const [stiffness, damping] = SPRINGS[name] ?? SPRINGS.snappy; return { type: "spring", stiffness, damping }; };

// Inline, not inline-block: a non-replaced inline box's padding and border are painted but do not take part in the
// line's height, and line-height:0 keeps its own font from adding to the line box. So a Kbd never changes the height
// of the line it sits on, at any size, in any font.
const CSS = `
.ts-kbd{--kbd-radius:var(--ts-kbd-radius,min(var(--ts-radius-sm),.42em));--kbd-border:var(--ts-kbd-border,1px);
  --kbd-line:var(--ts-kbd-line,color-mix(in srgb,var(--ts-ink) 20%,transparent));--kbd-fill:var(--ts-kbd-fill,color-mix(in srgb,var(--ts-ink) 5%,transparent));
  --kbd-divider-line:var(--ts-kbd-divider-line,color-mix(in srgb,var(--ts-ink) 13%,transparent));--kbd-ink:var(--ts-kbd-ink,currentColor);
  --kbd-lit-fill:var(--ts-kbd-lit-fill,var(--ts-accent));--kbd-lit-ink:var(--ts-kbd-lit-ink,var(--ts-accent-ink));
  --kbd-success-line:var(--ts-kbd-success-line,var(--ts-accent));--kbd-success-fill:var(--ts-kbd-success-fill,color-mix(in srgb,var(--ts-accent) 12%,transparent));--kbd-success-ink:var(--ts-kbd-success-ink,var(--ts-accent-text));
  --kbd-pad-y:var(--ts-kbd-pad-y,.2em);--kbd-pad-x:var(--ts-kbd-pad-x,.42em);--kbd-wire-width:var(--ts-kbd-wire-width,.62em);--kbd-wire-c:color-mix(in srgb,currentColor 34%,transparent);--kbd-ring-reach:6px;
  position:relative;display:inline;white-space:nowrap;direction:ltr;unicode-bidi:isolate;vertical-align:baseline;
  font-family:inherit;font-family:var(--ts-font);font-size:.86em;font-weight:540;font-style:normal;line-height:0;letter-spacing:.01em;
  font-variant-numeric:tabular-nums;color:inherit;text-transform:none;-webkit-text-size-adjust:none}
.ts-kbd[data-size=sm]{font-size:.78em}
.ts-kbd[data-size=lg]{font-size:.94em}
.ts-kbd[data-tone=onAccent]{--kbd-line:var(--ts-kbd-line,color-mix(in srgb,currentColor 38%,transparent));--kbd-fill:var(--ts-kbd-fill,color-mix(in srgb,currentColor 14%,transparent));
  --kbd-divider-line:var(--ts-kbd-divider-line,color-mix(in srgb,currentColor 26%,transparent));
  --kbd-lit-fill:var(--ts-kbd-lit-fill,var(--ts-accent-ink));--kbd-lit-ink:var(--ts-kbd-lit-ink,var(--ts-accent));
  --kbd-success-line:var(--ts-kbd-success-line,currentColor);--kbd-success-fill:var(--ts-kbd-success-fill,color-mix(in srgb,currentColor 24%,transparent));--kbd-success-ink:var(--ts-kbd-success-ink,currentColor)}
.ts-kbd[data-tone=plain]{--kbd-line:var(--ts-kbd-line,transparent);--kbd-fill:var(--ts-kbd-fill,transparent);--kbd-divider-line:var(--ts-kbd-divider-line,transparent);--kbd-pad-x:var(--ts-kbd-pad-x,.1em);--kbd-ink:var(--ts-kbd-ink,color-mix(in srgb,currentColor 78%,transparent));
  --kbd-success-line:var(--ts-kbd-success-line,transparent);--kbd-success-fill:var(--ts-kbd-success-fill,transparent)}
.ts-kbd__face{display:inline}
.ts-kbd__step{all:unset;display:inline;padding:var(--kbd-pad-y) 0;border:var(--kbd-border) solid var(--kbd-line);border-radius:var(--kbd-radius);
  background:var(--kbd-fill);color:var(--kbd-ink);font:inherit;line-height:0;
  transition:border-color .2s ease,background-color .2s ease,color .2s ease}
.ts-kbd__key{all:unset;position:relative;display:inline;padding:var(--kbd-pad-y) var(--kbd-pad-x);font:inherit;line-height:0;color:inherit;
  transition:background-color .18s ease,color .18s ease}
.ts-kbd__key.is-char{padding-inline:calc(var(--kbd-pad-x) + .06em)}
.ts-kbd__key.is-mono{font-family:var(--ts-font-mono);font-weight:600}
.ts-kbd__key::before{content:attr(data-glyph)}
.ts-kbd__key[data-hold]::before{content:attr(data-hold);color:transparent}
.ts-kbd__key + .ts-kbd__plus + .ts-kbd__key{border-inline-start:var(--kbd-border) solid var(--kbd-divider-line)}
.ts-kbd__key:first-child{border-start-start-radius:calc(var(--kbd-radius) - var(--kbd-border));border-end-start-radius:calc(var(--kbd-radius) - var(--kbd-border))}
.ts-kbd__key:last-child{border-start-end-radius:calc(var(--kbd-radius) - var(--kbd-border));border-end-end-radius:calc(var(--kbd-radius) - var(--kbd-border))}
.ts-kbd__key[data-lit],.ts-kbd__key[data-force-lit]{background:var(--kbd-lit-fill);color:var(--kbd-lit-ink);transition-duration:0s}
.ts-kbd[data-tone=plain] .ts-kbd__key[data-lit],.ts-kbd[data-tone=plain] .ts-kbd__key[data-force-lit]{background:var(--ts-kbd-lit-fill,color-mix(in srgb,var(--ts-accent) 16%,transparent));color:var(--ts-kbd-lit-ink,var(--ts-accent-text))}
.ts-kbd__step[data-done],.ts-kbd[data-success] .ts-kbd__step,.ts-kbd[data-force=success] .ts-kbd__step{border-color:var(--kbd-success-line);background:var(--kbd-success-fill);color:var(--kbd-success-ink)}
.ts-kbd[data-tone=plain][data-success] .ts-kbd__step,.ts-kbd[data-tone=plain][data-force=success] .ts-kbd__step{color:var(--ts-kbd-success-ink,var(--ts-accent-text))}
.ts-kbd__copy{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:pre}
.ts-kbd__say{-webkit-user-select:none;user-select:none}
.ts-kbd__wire{position:relative;display:inline-block;width:var(--kbd-wire-width);height:var(--kbd-border);margin:0 .28em;vertical-align:middle;
  background:var(--kbd-wire-c);border-radius:1px}
.ts-kbd[data-tone=plain] .ts-kbd__wire{background:color-mix(in srgb,currentColor 30%,transparent)}
.ts-kbd__run{position:absolute;inset:0;border-radius:inherit;background:var(--kbd-success-line);transform:scaleX(0);transform-origin:0 50%}
.ts-kbd__wire[data-on] .ts-kbd__run,.ts-kbd[data-success] .ts-kbd__run,.ts-kbd[data-force=success] .ts-kbd__run{transform:scaleX(1)}
.ts-kbd[data-tone=plain] .ts-kbd__run{background:var(--ts-kbd-success-line,var(--ts-accent-text))}
.ts-kbd__ring{position:absolute;inset:calc(var(--kbd-pad-y) * -1 - var(--kbd-border));border:1.5px solid var(--kbd-success-line);border-radius:calc(var(--kbd-radius) + 1px);
  opacity:0;pointer-events:none}
.ts-kbd[data-tone=plain] .ts-kbd__ring{border-color:var(--ts-kbd-success-line,var(--ts-accent-text))}
.ts-kbd[data-flash] .ts-kbd__step{animation:ts-kbd-flash .42s ease-out}
@keyframes ts-kbd-flash{from{background-color:var(--kbd-lit-fill);color:var(--kbd-lit-ink)}}
.ts-kbd[data-disabled]{opacity:.48}
@media (forced-colors:active){
  .ts-kbd__step{border-color:CanvasText;background:Canvas;color:CanvasText}
  .ts-kbd__key[data-lit],.ts-kbd__key[data-force-lit]{background:Highlight;color:HighlightText;forced-color-adjust:none}
  .ts-kbd__step[data-done],.ts-kbd[data-success] .ts-kbd__step,.ts-kbd[data-force=success] .ts-kbd__step{border-color:Highlight}
  .ts-kbd__wire,.ts-kbd__run{background:CanvasText}
}
@media print{
  .ts-kbd__step{background:none;border-color:currentColor;color:inherit}
  .ts-kbd__key[data-lit]{background:none;color:inherit}
  .ts-kbd__ring,.ts-kbd__run{display:none}
}
`;
registerStyles("ts-kbd", CSS);

// ── keys: names, glyphs, spoken names, copy text ─────────────────────────────────────────────────────────────────
const MODS = ["ctrl", "alt", "shift", "meta"];
const IS_MOD = new Set(MODS);
// the order modifiers are written in: Apple's ⌃ ⌥ ⇧ ⌘, and Ctrl Alt Shift Win elsewhere
const ORDER = { mac: ["ctrl", "alt", "shift", "meta"], other: ["meta", "ctrl", "alt", "shift"] };
const ALIAS = {
  mod: "mod", cmd: "meta", command: "meta", meta: "meta", super: "meta", win: "meta", windows: "meta", os: "meta",
  ctrl: "ctrl", control: "ctrl", alt: "alt", option: "alt", opt: "alt", shift: "shift",
  enter: "enter", return: "enter", backspace: "backspace", delete: "delete", del: "delete", escape: "escape", esc: "escape",
  tab: "tab", space: "space", spacebar: "space", up: "up", arrowup: "up", down: "down", arrowdown: "down", left: "left",
  arrowleft: "left", right: "right", arrowright: "right", home: "home", end: "end", pageup: "pageup", pgup: "pageup",
  pagedown: "pagedown", pgdn: "pagedown", capslock: "capslock", plus: "+", minus: "-",
};
// one settled glyph per key; only the modifiers change with the platform
const GLYPH = {
  meta: { mac: "⌘", windows: "Win", linux: "Super" }, ctrl: { mac: "⌃", other: "Ctrl" }, alt: { mac: "⌥", other: "Alt" },
  shift: "⇧", enter: "↵", backspace: "⌫", delete: "Del", escape: "Esc", tab: "Tab", space: "Space", capslock: "⇪",
  up: "↑", down: "↓", left: "←", right: "→", home: "Home", end: "End", pageup: "PgUp", pagedown: "PgDn",
};
// the widest form of a key that depends on the platform: what an unresolved face is held open to
const HOLD = { meta: "Super", ctrl: "Ctrl", alt: "Alt" };
const pick = (table, id, pf) => { const v = table[id]; if (v == null || typeof v === "string") return v; return v[pf] ?? v.other ?? v.windows; };
const glyphOf = (id) => (GLYPH[id] && typeof GLYPH[id] === "string" ? GLYPH[id] : /^[a-z]$/.test(id) || /^f\d+$/.test(id) ? id.toUpperCase() : id);

function norm(name) {
  const s = String(name ?? "").trim();
  if (!s) return s === "" && name === " " ? "space" : null;
  const l = s.toLowerCase();
  if (ALIAS[l]) return ALIAS[l];
  if (/^f([1-9]|1\d|2[0-4])$/.test(l)) return l;
  if (s.length === 1) return /[a-z]/i.test(s) ? l : s;
  return l;
}
// "mod+shift+p" → ["mod", "shift", "p"]; a "+" at the end is the plus key ("mod++")
const parseStep = (s) => (s === "+" ? ["+"] : s.split(/\+(?!$)/).map(norm).filter(Boolean));
function parseKeys(keys, children) {
  if (Array.isArray(keys)) return keys.map((item) => (Array.isArray(item) ? item.map(norm).filter(Boolean) : parseStep(String(item)))).filter((s) => s.length);
  if (typeof keys === "string" && keys.trim()) return keys.trim().split(/\s+/).map(parseStep).filter((s) => s.length);
  if (typeof children === "string" || typeof children === "number") { const k = norm(String(children)); return k ? [[k]] : []; }
  return [];
}
// a step for one platform: `mod` resolved, modifiers in the platform's order, then the one main key
function resolveStep(raw, pf) {
  const apple = pf === "mac";
  const ids = raw.map((k) => (k === "mod" ? (apple ? "meta" : pf === "pending" ? "mod" : "ctrl") : k));
  const mods = [...new Set(ids.filter((k) => IS_MOD.has(k) || k === "mod"))];
  const rest = ids.filter((k) => !IS_MOD.has(k) && k !== "mod");
  const order = apple ? ORDER.mac : ["mod", ...ORDER.other];
  mods.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { keys: [...mods, ...rest], mods: new Set(mods), main: rest.length ? rest[rest.length - 1] : null };
}

// ── the platform, read once per page ─────────────────────────────────────────────────────────────────────────────
const PLATFORMS = new Set(["mac", "windows", "linux"]);
let SEEN;
function detectPlatform() {
  if (SEEN !== undefined) return SEEN;
  if (typeof navigator === "undefined") return null;
  const p = (navigator.userAgentData?.platform || navigator.platform || "") + " " + (navigator.userAgent || "");
  SEEN = /mac|iphone|ipad|ipod/i.test(p) ? "mac" : /win/i.test(p) ? "windows" : "linux";
  return SEEN;
}
const never = () => () => {};
const no = () => false;
const yes = () => true;
// "pending" on a server and in the render that hydrates its HTML; the platform from the first client render on
function usePlatform(platform) {
  const fixed = PLATFORMS.has(platform) ? platform : null;
  const hydrating = useSyncExternalStore(never, no, yes);
  const born = useRef(hydrating).current;
  const [late, setLate] = useState(null);
  // committed before paint: an update set in a layout effect is flushed synchronously, in the same task
  useIsoLayoutEffect(() => { if (!fixed && born && !late) setLate(detectPlatform()); }, [fixed]);
  if (fixed) return fixed;
  if (late) return late;
  if (born) return "pending";
  return detectPlatform() ?? "pending";
}

// ── one listener for every listening Kbd on the page ─────────────────────────────────────────────────────────────
const LISTENING = new Set();
const NAMED = {
  Enter: "enter", Escape: "escape", Esc: "escape", Backspace: "backspace", Delete: "delete", Tab: "tab", " ": "space", Spacebar: "space",
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Home: "home", End: "end", PageUp: "pageup", PageDown: "pagedown",
  CapsLock: "capslock", Meta: "meta", OS: "meta", Control: "ctrl", Alt: "alt", AltGraph: "alt", Shift: "shift",
};
// The key a press means. Letters match by the key the layout produces (so a Dvorak or AZERTY reader presses the
// letter they see); when Option or another layer changes what a letter key produces (Option+P gives π on an Apple
// keyboard, a Cyrillic layout gives п), it falls back to the physical key. Digits fall back to the physical key
// under Shift or Option. Other characters match by what is produced.
function idOf(e) {
  const k = e.key, c = e.code || "";
  if (NAMED[k]) return NAMED[k];
  if (/^F\d{1,2}$/.test(k)) return k.toLowerCase();
  if (/^Key[A-Z]$/.test(c) && (e.altKey || !/^[a-z]$/i.test(k))) return c.slice(3).toLowerCase();
  if (/^Digit\d$/.test(c) && (e.altKey || e.shiftKey || !/^\d$/.test(k))) return c.slice(5);
  if (k && k.length === 1) return /[a-z]/i.test(k) ? k.toLowerCase() : k;
  return null;
}
const TEXT_INPUT = /^(text|search|email|url|tel|password|number|date|datetime-local|month|time|week)$/;
function editable(t) {
  if (!t || t.nodeType !== 1) return false;
  if (t.isContentEditable) return true;
  if (t.tagName === "TEXTAREA" || t.tagName === "SELECT") return true;
  return t.tagName === "INPUT" && TEXT_INPUT.test(t.type || "text");
}
// does this press complete the step? exactly its modifiers, nothing more (Shift is ignored for a produced symbol
// such as "?" unless the step names Shift)
function stepMatches(step, id, e) {
  if (!step) return false;
  const want = step.mods, held = { meta: e.metaKey, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey };
  if (step.main === null) {
    if (!want.has(id)) return false;
    return MODS.every((m) => !!held[m] === want.has(m));
  }
  if (id !== step.main) return false;
  const symbol = id.length === 1 && !/[a-z0-9]/.test(id);
  return MODS.every((m) => (m === "shift" && symbol && !want.has("shift")) || !!held[m] === want.has(m));
}
function onDown(e) {
  if (e.isComposing || e.keyCode === 229) return;
  const id = idOf(e);
  if (!id) return;
  const inField = editable(e.target);
  for (const reg of [...LISTENING]) reg.down(e, id, inField);
}
function onUp(e) {
  const id = idOf(e);
  for (const reg of LISTENING) reg.up(id);
}
function onBlur() { for (const reg of LISTENING) reg.release(); }
function listen(reg) {
  if (LISTENING.size === 0) {
    document.addEventListener("keydown", onDown);
    document.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
  }
  LISTENING.add(reg);
  return () => {
    LISTENING.delete(reg);
    if (LISTENING.size === 0) {
      document.removeEventListener("keydown", onDown);
      document.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    }
  };
}

// One listening Kbd: its progress through a sequence, its single timer, the keys it lights.
function makeListener(root, steps, opts) {
  let progress = 0, timer = null, drain = null, ring = null;
  // read once: the listener is rebuilt whenever the keys change, and React keeps these nodes between renders
  const keyEls = [...root.querySelectorAll(".ts-kbd__key[data-k]")].map((el) => ({ el, id: el.dataset.k, s: Number(el.dataset.s) }));
  const stepEls = [...root.querySelectorAll(".ts-kbd__step")];
  const wireEls = [...root.querySelectorAll(".ts-kbd__wire")];
  const ringEl = root.querySelector(".ts-kbd__ring");
  const ids = new Set(keyEls.map((k) => k.id));
  const lit = new Set();
  const stepsEl = () => stepEls;
  const wires = () => wireEls;
  const unlightAll = () => { for (const el of lit) el.removeAttribute("data-lit"); lit.clear(); };
  const light = (s, id, on) => {
    for (const k of keyEls) if (k.id === id && (s === null || k.s === s)) {
      if (on) { k.el.setAttribute("data-lit", ""); lit.add(k.el); } else if (lit.delete(k.el)) k.el.removeAttribute("data-lit");
    }
  };
  const clearTimer = () => { clearTimeout(timer); timer = null; drain?.cancel(); drain = null; };
  const reset = () => {
    if (progress === 0 && timer === null) return;
    clearTimer();
    progress = 0;
    for (const s of stepsEl()) s.removeAttribute("data-done");
    for (const w of wires()) w.removeAttribute("data-on");
  };
  const advance = () => {
    const s = stepsEl()[progress - 1], w = wires()[progress - 1];
    s?.setAttribute("data-done", "");
    clearTimer();
    if (w) {
      w.setAttribute("data-on", "");
      const run = w.firstElementChild;
      if (run && !opts.current.reduce && run.animate) drain = run.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: opts.current.sequenceMs, easing: "linear", fill: "forwards" });
    }
    timer = setTimeout(() => { reset(); unlightAll(); }, opts.current.sequenceMs);
  };
  const confirm = () => {
    if (opts.current.reduce) {
      root.removeAttribute("data-flash");
      void root.offsetWidth;   // restart the one-off fill change
      root.setAttribute("data-flash", "");
      return;
    }
    const el = ringEl;
    if (!el) return;
    ring?.stop();
    // the ring leaves the face by the same distance on every side (--kbd-ring-reach), so a wide combination and a
    // single key get the same ring: one transform, its two scales measured from the face at this moment
    const reach = parseFloat(getComputedStyle(root).getPropertyValue("--kbd-ring-reach")) || 6;
    const w = el.offsetWidth || 1, h = el.offsetHeight || 1;
    el.style.willChange = "transform, opacity";
    ring = animate(el, { transform: ["scale(1, 1)", `scale(${1 + (2 * reach) / w}, ${1 + (2 * reach) / h})`], opacity: [1, 0] },
      { ...springOf(opts.current.spring), opacity: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] } });
    ring.then(() => { el.style.willChange = ""; ring = null; }, () => { el.style.willChange = ""; });
  };
  return {
    down(e, id, inField) {
      // a key this Kbd does not show changes nothing, unless it breaks a sequence in progress
      if (progress === 0 && !ids.has(id)) return;
      const o = opts.current;
      if (o.disabled || (inField && !o.allowInFields)) return;
      const step = steps[progress];
      if (step && step.keys.includes(id)) light(progress, id, true);
      if (e.repeat) return;
      if (stepMatches(step, id, e)) {
        progress++;
        if (progress < steps.length) { advance(); return; }
        reset();
        root.setAttribute("data-success", "");
        if (o.preventDefault) e.preventDefault();
        confirm();
        o.onMatch?.(e);
        return;
      }
      if (IS_MOD.has(id)) return;
      // a wrong key ends a sequence in progress; it may also be the first key of a new one
      if (progress > 0) {
        unlightAll();
        reset();
        if (stepMatches(steps[0], id, e)) { light(0, id, true); progress = 1; if (steps.length === 1) return; advance(); }
      }
    },
    up(id) {
      if (!id || lit.size === 0) return;
      light(null, id, false);
      // an Apple keyboard sends no keyup for keys let go while Command was held: Command's keyup lets go of all
      if (id === "meta") unlightAll();
    },
    release() { unlightAll(); reset(); },
    stop() { reset(); unlightAll(); ring?.stop(); ring = null; root.removeAttribute("data-success"); root.removeAttribute("data-flash"); },
  };
}

const SIZE_SET = new Set(["sm", "md", "lg"]);
const TONE_SET = new Set(["default", "onAccent", "plain"]);

/**
 * Kbd — see the note at the top of the file. `keys` is a string ("mod+k", "g i", "mod+shift+p") or an array of
 * steps, each a string or an array of key names taken literally ([["mod", "+"]] is Command or Control and Plus).
 * The ref goes to the root element.
 */
export const Kbd = forwardRef(function Kbd({
  keys = "",
  children,
  platform = "auto",
  size = "md",
  tone = "default",
  listen: listening = false,
  onMatch,
  allowInFields = false,
  preventDefault = false,
  sequenceMs = 1000,
  spring = "snappy",
  label = "",
  labels,
  disabled = false,
  demo = false,
  as: Tag = "kbd",
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-kbd", CSS);
  const raw = parseKeys(keys, children);
  // the sample panel is a file of its own, loaded by the gallery and the docs: where it is not loaded, `demo`
  // changes nothing
  const Sample = !raw.length && demo ? sampleOf() : null;
  if (Sample) return <>{sheetTag}<Sample ref={ref} platform={platform} size={size} tone={tone} disabled={disabled} forceState={forceState} className={className} style={style} rest={rest} /></>;
  if (!raw.length) return null;
  return (
    <>{sheetTag}<KbdView innerRef={ref} raw={raw} platform={platform} size={size} tone={tone} listening={listening} onMatch={onMatch} allowInFields={allowInFields}
      preventDefault={preventDefault} sequenceMs={sequenceMs} spring={spring} label={label} labels={labels} disabled={disabled} Tag={Tag}
      forceState={forceState} className={className} style={style} rest={rest} /></>
  );
});

function KbdView({ raw, platform, size, tone, listening, onMatch, allowInFields, preventDefault, sequenceMs, spring, label, labels, disabled, Tag, forceState, className, style, rest, innerRef }) {
  const reduce = useReducedMotion();
  const pf = usePlatform(platform);
  const pending = pf === "pending";
  const apple = pf === "mac";
  const steps = raw.map((s) => resolveStep(s, pf));
  const isOff = disabled || forceState === "disabled";
  const seq = steps.length > 1;

  const own = useRef(null);
  const setRef = useCallback((el) => { own.current = el; if (typeof innerRef === "function") innerRef(el); else if (innerRef) innerRef.current = el; }, [innerRef]);

  // the latest props, read by the shared listener at the moment of a key press
  const opts = useRef(null);
  opts.current = { onMatch, allowInFields, preventDefault, sequenceMs: Math.max(100, Number(sequenceMs) || 1000), spring, reduce, disabled: isOff };
  const signature = steps.map((s) => s.keys.join("+")).join(" ");
  useEffect(() => {
    // a disabled Kbd is not listening: it holds no place among the listeners, so a page of disabled ones has none
    if (!listening || isOff || pending || !own.current || typeof document === "undefined") return;
    const reg = makeListener(own.current, steps, opts);
    const off = listen(reg);
    return () => { off(); reg.stop(); };
    // the steps are described by their signature
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, isOff, pending, signature]);

  const say = usePhrases("kbd", WORDS, labels);
  const p = pending ? "other" : pf;
  // a word for this platform: the name itself (from labels or a Phrasebook), then its platform's form, then the other one
  const word = (key) => { const v = say(key) ?? (PF_WORD[p] ? say(key + PF_WORD[p]) : null) ?? say(key + "Other"); return v == null ? undefined : String(v); };
  const sayKey = (id) => {
    if (id === "mod") return word("mod") ?? word("ctrl");
    return word(id) ?? (/^[a-z]$/.test(id) || /^f\d+$/.test(id) ? id.toUpperCase() : id);
  };
  const then = word("then");
  const spoken = label || steps.map((s) => s.keys.map(sayKey).join(" ")).join(` ${then} `);
  const copyKey = (id) => {
    if (apple) return pick(GLYPH, id, "mac") ?? glyphOf(id);
    if (id === "mod") return word("copyCtrl");
    return (/^[a-z]{2,}$/.test(id) ? word("copy" + id[0].toUpperCase() + id.slice(1)) : undefined) ?? glyphOf(id);
  };
  const forcedLit = forceState === "active";

  return (
    <Tag ref={setRef} className={"ts-kbd" + (className ? " " + className : "")} data-size={SIZE_SET.has(size) ? size : "md"} data-tone={TONE_SET.has(tone) ? tone : "default"}
      data-kind={seq ? "sequence" : steps[0].keys.length > 1 ? "combination" : "key"} data-platform={pf}
      data-force={forceState === "success" ? "success" : undefined} style={style} {...rest}
      data-disabled={flag(isOff)} data-success={flag(forceState === "success")}>
      <span className="ts-sr ts-kbd__say">{spoken}</span>
      <span className="ts-kbd__face" aria-hidden="true">
        {steps.map((s, si) => (
          <StepFace key={si} si={si} step={s} pf={pf} apple={apple} copyKey={copyKey} last={si === steps.length - 1} then={then}
            forcedLit={forcedLit && si === 0} />
        ))}
      </span>
      <span className="ts-kbd__ring" aria-hidden="true" />
    </Tag>
  );
}

function StepFace({ si, step, pf, apple, copyKey, last, then, forcedLit }) {
  const pending = pf === "pending";
  const n = step.keys.length;
  return (
    <>
      <kbd className="ts-kbd__step" data-s={si}>
        {step.keys.map((id, ki) => {
          const varies = id === "mod" || HOLD[id];
          const glyph = id === "mod" ? null : pick(GLYPH, id, pf === "mac" ? "mac" : pf) ?? glyphOf(id);
          const hold = pending && varies ? HOLD[id === "mod" ? "ctrl" : id] : undefined;
          // the modifiers of a combination light in the forced "active" state; its main key does not
          const lit = forcedLit && n > 1 && step.mods.has(id);
          return (
            <Fragment key={ki}>
              <kbd className={"ts-kbd__key" + ((hold ?? glyph ?? "").length === 1 ? " is-char" : "") + (/^[a-z0-9]$/.test(id) ? " is-mono" : "")} data-k={id} data-s={si}
                data-glyph={hold ? "" : glyph} data-hold={hold} data-force-lit={lit ? "" : undefined}>
                <span className="ts-kbd__copy">{copyKey(id)}</span>
              </kbd>
              {ki < n - 1 && <span className="ts-kbd__plus ts-kbd__copy">{apple ? "" : "+"}</span>}
            </Fragment>
          );
        })}
      </kbd>
      {!last && <><span className="ts-kbd__copy">{` ${then} `}</span><span className="ts-kbd__wire" data-w={si}><span className="ts-kbd__run" /></span></>}
    </>
  );
}

// The sample panel is handed to the component by its own file when that file is loaded. Read here, below the
// component, `Kbd` is the exported component; inside its own function the name is the function, which holds no sample.
function sampleOf() { return Kbd.sample; }
