"use client";
import { forwardRef, useEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, flag, itemAttrs } from "../_shared/theme.jsx";

/**
 * Section Nav — the list of a long page's sections that shows where the reader is and takes them to any of them.
 *
 * The rule that places the marker: every section has a destination, the scroll position at which its top sits at
 * the reading line (the scroller's top plus `offset` plus the section's own scroll-margin-top). Between two
 * destinations the marker sits between the two items in the same proportion, so it glides with the page and never
 * snaps. The current item (aria-current, bold) is the last section whose destination has been reached.
 * The ends: before the first destination the first item is current. Sections at the end that are too short ever to
 * reach the reading line share the last stretch of scrolling equally (the stretch starts when the first of them
 * reaches the middle of the space under the reading line, and is at least half of that space), so each of them is
 * current for a while and the last one exactly at the bottom. A page shorter than its window marks the first.
 * A press marks its destination at once and the marker travels there on the named spring while the browser scrolls
 * the page to that same destination; the sections passed on the way are not marked. When the page arrives the two
 * agree, because the marker's place is computed from the same destinations.
 *
 * Driven by the scroll position: one passive scroll listener, one frame per scroll event, nothing at rest. One
 * ResizeObserver keeps the measured places true (a section that grows, a picture that loads, the list itself).
 * Items are real links to #id. The address is written (history.replaceState) only on a press and only with `hash`.
 */

// The kit's named springs (tokens.json motion.springs): the one place a spring is taken by its name.
const SPRINGS = {
  snappy: { stiffness: 420, damping: 34 },
  settle: { stiffness: 220, damping: 24 },
  soft: { stiffness: 120, damping: 18 },
  entrance: { stiffness: 90, damping: 16 },
  playful: { stiffness: 90, damping: 9 },
};
const springOf = (name) => ({ type: "spring", ...(SPRINGS[name] ?? SPRINGS.settle), restDelta: 0.001, restSpeed: 0.01 });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const WINDOW = "window";
const resolve = (t) => (t && typeof t === "object" && "current" in t ? t.current : t ?? null);
const SCROLL_KEYS = new Set(["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " ", "Spacebar"]);

const CSS = `
.ts-snav{--snav-rail:var(--ts-section-nav-rail,2px);--snav-marker:var(--ts-section-nav-marker,2px);--snav-marker-radius:var(--ts-section-nav-marker-radius,99px);--snav-marker-inset:var(--ts-section-nav-marker-inset,7px);
  --snav-row:var(--ts-section-nav-row,34px);--snav-sub-row:var(--ts-section-nav-sub-row,30px);--snav-indent:var(--ts-section-nav-indent,16px);--snav-sub-indent:var(--ts-section-nav-sub-indent,28px);--snav-gap:var(--ts-section-nav-gap,2px);
  --snav-rail-fill:var(--ts-section-nav-rail-fill,var(--ts-line));--snav-read-fill:var(--ts-section-nav-read-fill,color-mix(in srgb,var(--ts-ink) 26%,transparent));--snav-marker-fill:var(--ts-section-nav-marker-fill,var(--ts-accent));
  position:relative;display:block;box-sizing:border-box;min-width:0;margin:0;font-family:var(--ts-font);color:var(--ts-ink);-webkit-tap-highlight-color:transparent}
.ts-snav[data-orient=horizontal]{--snav-row:var(--ts-section-nav-row,40px);--snav-sub-row:var(--ts-section-nav-sub-row,40px);--snav-marker-inset:var(--ts-section-nav-marker-inset,12px)}
.ts-snav__scroll{position:relative;min-width:0}
.ts-snav__track{position:relative}
.ts-snav__track::before{content:"";position:absolute;inset-inline-start:0;top:0;bottom:0;width:var(--snav-rail);border-radius:var(--snav-marker-radius);background:var(--snav-rail-fill);pointer-events:none}
.ts-snav__list,.ts-snav__sub{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:var(--snav-gap)}
.ts-snav__sub{margin-top:var(--snav-gap)}
.ts-snav__link{position:relative;display:flex;align-items:center;box-sizing:border-box;min-height:var(--snav-row);padding-block:6px;padding-inline:var(--snav-indent) 10px;
  border-radius:var(--ts-radius-sm);font-size:14px;line-height:1.3;letter-spacing:-0.01em;color:var(--ts-ink2);text-decoration:none;cursor:pointer;transition:color .2s ease}
.ts-snav__link[data-sub]{min-height:var(--snav-sub-row);padding-inline-start:var(--snav-sub-indent);font-size:13px}
.ts-snav__lbl{display:inline-grid;min-width:0}
.ts-snav__lbl>span,.ts-snav__lbl::after{grid-area:1/1}
.ts-snav__lbl::after{content:attr(data-label);font-weight:600;visibility:hidden;pointer-events:none;-webkit-user-select:none;user-select:none}
.ts-snav__link[aria-current]{color:var(--ts-ink)}
.ts-snav__link[aria-current] .ts-snav__lbl>span{font-weight:600}
@media (hover:hover){.ts-snav:not([data-disabled]) .ts-snav__link:hover{color:var(--ts-ink)}}
.ts-snav__link:focus-visible,.ts-snav__link[data-force=focus]{outline:2px solid var(--ts-focus);outline-offset:-2px}
.ts-snav[data-disabled] .ts-snav__link{cursor:not-allowed;opacity:.5}
.ts-snav__mk,.ts-snav__fill{position:absolute;inset-inline-start:0;top:0;pointer-events:none}
.ts-snav__mk>span{position:absolute;left:0;top:0;display:block;transform-origin:0 0;background:var(--snav-marker-fill);border-radius:var(--snav-marker-radius)}
.ts-snav__fill{background:var(--snav-read-fill);transform-origin:0 0}
.ts-snav[data-orient=vertical] .ts-snav__mk,.ts-snav[data-orient=vertical] .ts-snav__fill{width:var(--snav-marker)}
.ts-snav[data-orient=vertical] .ts-snav__fill{width:var(--snav-rail);height:100px}
.ts-snav[data-orient=vertical] .ts-snav__mk>span{width:var(--snav-marker)}
.ts-snav:not([data-ready]) .ts-snav__mk,.ts-snav:not([data-ready]) .ts-snav__fill{opacity:0}
.ts-snav:not([data-ready])[data-orient=vertical] .ts-snav__link[aria-current]::before{content:"";position:absolute;inset-inline-start:0;top:var(--snav-marker-inset);bottom:var(--snav-marker-inset);width:var(--snav-marker);border-radius:var(--snav-marker-radius);background:var(--snav-marker-fill)}
.ts-snav:not([data-ready])[data-orient=horizontal] .ts-snav__link[aria-current]::before{content:"";position:absolute;bottom:0;inset-inline:var(--snav-marker-inset);height:var(--snav-marker);border-radius:var(--snav-marker-radius);background:var(--snav-marker-fill)}
/* horizontal: a row that scrolls itself sideways to keep the current item in view */
.ts-snav[data-orient=horizontal] .ts-snav__scroll{overflow-x:auto;overflow-y:hidden;scrollbar-width:none;overscroll-behavior-x:contain;--fs:0px;--fe:0px;
  -webkit-mask-image:linear-gradient(to right,transparent,black var(--fs),black calc(100% - var(--fe)),transparent);mask-image:linear-gradient(to right,transparent,black var(--fs),black calc(100% - var(--fe)),transparent)}
.ts-snav[data-orient=horizontal] .ts-snav__scroll::-webkit-scrollbar{display:none}
.ts-snav[data-orient=horizontal] .ts-snav__track{width:max-content;min-width:100%}
.ts-snav[data-orient=horizontal] .ts-snav__track::before{inset-inline:0;top:auto;bottom:0;width:auto;height:var(--snav-rail)}
.ts-snav[data-orient=horizontal] .ts-snav__list,.ts-snav[data-orient=horizontal] .ts-snav__sub{flex-direction:row;align-items:center;gap:var(--snav-gap)}
.ts-snav[data-orient=horizontal] .ts-snav__list>li{display:flex;align-items:center;gap:var(--snav-gap)}
.ts-snav[data-orient=horizontal] .ts-snav__sub{margin:0}
.ts-snav[data-orient=horizontal] .ts-snav__link{padding-block:0;padding-inline:12px;white-space:nowrap;border-radius:var(--ts-radius-sm) var(--ts-radius-sm) 0 0}
.ts-snav[data-orient=horizontal] .ts-snav__link[data-sub]{padding-inline:10px;font-size:13px}
.ts-snav[data-orient=horizontal] .ts-snav__mk,.ts-snav[data-orient=horizontal] .ts-snav__fill{left:0;right:auto;top:auto;bottom:0;height:var(--snav-marker)}
.ts-snav[data-orient=horizontal] .ts-snav__fill{height:var(--snav-rail);width:100px}
.ts-snav[data-orient=horizontal] .ts-snav__mk>span{height:var(--snav-marker)}
@media (max-width:640px),(pointer:coarse){
  .ts-snav,.ts-snav[data-orient=horizontal]{--snav-row:var(--ts-section-nav-row,44px);--snav-sub-row:var(--ts-section-nav-sub-row,44px)}
  .ts-snav__link,.ts-snav__link[data-sub]{font-size:15px}
  .ts-snav[data-orient=horizontal] .ts-snav__link{min-width:44px;justify-content:center}
}
@media (prefers-reduced-motion:reduce){.ts-snav__link{transition:none}}
@media print{
  .ts-snav__mk,.ts-snav__fill,.ts-snav__track::before,.ts-snav .ts-snav__link::before{display:none}
  .ts-snav[data-orient=horizontal] .ts-snav__scroll{overflow:visible;-webkit-mask-image:none;mask-image:none}
  .ts-snav[data-orient=horizontal] .ts-snav__track{width:auto}
  .ts-snav[data-orient=horizontal] .ts-snav__list{flex-wrap:wrap}
  .ts-snav__link{color:inherit;opacity:1}
}
@media (forced-colors:active){
  .ts-snav__mk>span{background:Highlight;forced-color-adjust:none}
  .ts-snav__fill,.ts-snav__track::before{background:GrayText;forced-color-adjust:none}
  .ts-snav__link[aria-current]{text-decoration:underline;text-underline-offset:3px}
}
`;
registerStyles("ts-section-nav", CSS);

/* ------------------------------------------------------------------------------------------------ the parts */

// items, flattened in reading order: { id, label, depth, children range }
function flatten(items) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || it.id === undefined || it.id === null) continue;
    out.push({ id: String(it.id), label: it.label ?? String(it.id), depth: 0, kids: [], attrs: itemAttrs(it) });
    const top = out[out.length - 1];
    for (const c of Array.isArray(it.children) ? it.children : []) {
      if (!c || c.id === undefined || c.id === null) continue;
      top.kids.push(out.length);
      out.push({ id: String(c.id), label: c.label ?? String(c.id), depth: 1, kids: [], attrs: itemAttrs(c) });
    }
  }
  return out;
}

// headings found in the page: the shallowest level is the top, anything deeper is one nested level under it
function readHeadings(root, selector) {
  let hs = [];
  try { hs = [...root.querySelectorAll(selector)].filter((h) => h.id); } catch { return []; }
  const level = (h) => Number(h.getAttribute("aria-level")) || Number(/^H([1-6])$/.exec(h.tagName)?.[1]) || 2;
  const top = hs.reduce((m, h) => Math.min(m, level(h)), 9);
  const out = [];
  for (const h of hs) {
    const label = h.textContent.replace(/\s+/g, " ").trim() || h.id;
    if (level(h) > top && out.length) (out[out.length - 1].children ??= []).push({ id: h.id, label });
    else out.push({ id: h.id, label });
  }
  return out;
}
const sameItems = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * SectionNav — a nav landmark of real links to a page's sections. The marker follows the reader continuously;
 * a press marks where the page will come to rest and the marker travels there with it.
 */
export const SectionNav = forwardRef(function SectionNav({
  items,
  from = "h2[id], h3[id]",
  root,
  orientation = "vertical",
  offset = 0,
  scroller,
  hash = true,
  focusTarget = true,
  value,
  defaultValue,
  onValueChange,
  spring = "settle",
  label = "On this page",
  disabled = false,
  demo = false,
  as = "nav",
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-section-nav", CSS);
  // the sample page is a file of its own, loaded by the gallery and the docs: where it is not loaded, `demo`
  // changes nothing
  const Sample = demo && !(Array.isArray(items) && items.length) ? sampleOf() : null;
  if (Sample) {
    return <>{sheetTag}<Sample ref={ref} className={className} style={style} rest={rest} orientation={orientation} spring={spring} label={label} disabled={disabled} focusTarget={focusTarget} offset={offset} value={value} defaultValue={defaultValue} onValueChange={onValueChange} forceState={forceState} /></>;
  }
  return <>{sheetTag}<Nav ref={ref} {...{ items, from, root, orientation, offset, scroller, hash, focusTarget, value, defaultValue, onValueChange, spring, label, disabled, as, forceState, className, style, rest }} /></>;
});

const Nav = forwardRef(function Nav({ items, from, root, orientation, offset, scroller, hash, focusTarget, value, defaultValue, onValueChange, spring, label, disabled, as, forceState, className, style, rest }, ref) {
  const reduce = !!useReducedMotion();
  const horizontal = orientation === "horizontal";
  const off = disabled || forceState === "disabled";

  // where the sections live and what scrolls, resolved after render (refs fill in late)
  const [scEl, setScEl] = useState(scroller == null ? WINDOW : null);
  const [rootEl, setRootEl] = useState(null);
  useEffect(() => {
    const s = scroller == null ? WINDOW : resolve(scroller);
    if (s !== scEl) setScEl(s);
    const r = resolve(root);
    if (r !== rootEl) setRootEl(r);
  });

  // the sections: the caller's items, else the headings found by `from` inside `root` (kept current as the page changes)
  const own = Array.isArray(items) && items.length > 0;
  const [found, setFound] = useState([]);
  useEffect(() => {
    if (own || !from || typeof document === "undefined") return;
    const base = rootEl ?? (scEl && scEl !== WINDOW ? scEl : document.body);
    if (!base) return;
    const scan = () => { const next = readHeadings(base, from); setFound((prev) => (sameItems(prev, next) ? prev : next)); };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(base, { childList: true, subtree: true, attributes: true, attributeFilter: ["id"] });
    return () => mo.disconnect();
  }, [own, from, rootEl, scEl]);
  const flat = flatten(own ? items : found);
  const flatKey = flat.map((f) => f.id + ":" + f.depth).join("|");

  // the current section: `value` when controlled; else our own, seeded by defaultValue, else the first
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => (defaultValue != null ? String(defaultValue) : null));
  const shown = controlled ? (value == null ? null : String(value)) : inner;
  let curIdx = flat.findIndex((f) => f.id === shown);
  if (curIdx < 0) curIdx = 0;

  const rootRef = useRef(null);
  const rowRef = useRef(null);
  const trackRef = useRef(null);
  const links = useRef([]);
  links.current.length = flat.length;
  const mk = useRef({}).current;
  const fillRef = useRef(null);
  const pos = useMotionValue(0);
  // what the handlers read: kept fresh every render, so listeners are added once per scroller
  const live = useRef({ reported: null, lock: null, anim: null, animTo: null });
  const L = live.current;
  Object.assign(L, { flat, reduce, horizontal, offset, controlled, onValueChange, spring, hash, focusTarget, scEl, off });
  if (L.reported === null) L.reported = flat[curIdx]?.id ?? null;
  // measured: P = the sections present on the page, in reading order: { i, d (destination), s, e (the item's extent on the list) }
  const G = useRef({ P: [], max: 0, r: 1, inset: 0, ready: false }).current;

  const setRef = (el) => { rootRef.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };

  /* ---------- reading the page */
  const scrollTop = () => (L.scEl === WINDOW ? window.scrollY : L.scEl ? L.scEl.scrollTop : 0);
  const docOf = () => rootRef.current?.ownerDocument ?? document;
  const target = (i) => { const f = L.flat[i]; return f ? docOf().getElementById(f.id) : null; };

  const measure = () => {
    const tr = trackRef.current, sc = L.scEl;
    if (!tr || !sc) return;
    const win = sc === WINDOW;
    const se = document.scrollingElement || document.documentElement;
    const vh = win ? se.clientHeight : sc.clientHeight;
    const max = Math.max(0, win ? se.scrollHeight - se.clientHeight : sc.scrollHeight - sc.clientHeight);
    const s = scrollTop();
    const base = win ? -s : sc.getBoundingClientRect().top + sc.clientTop - s;
    const P = [];
    L.flat.forEach((f, i) => {
      const el = target(i), a = links.current[i];
      if (!el || !a) return;
      const smt = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const raw = el.getBoundingClientRect().top - base - L.offset - smt;
      const seg = L.horizontal ? { s: a.offsetLeft, e: a.offsetLeft + a.offsetWidth } : { s: a.offsetTop, e: a.offsetTop + a.offsetHeight };
      P.push({ i, raw, d: clamp(raw, 0, max), ...seg });
    });
    for (let k = 1; k < P.length; k++) P[k].d = Math.max(P[k].d, P[k - 1].d);
    if (max < 1) for (const p of P) p.d = 0;
    else if (P.length) {
      // the sections that can never reach the reading line share the last stretch of scrolling
      let k0 = -1;
      for (let k = 0; k < P.length; k++) if (P[k].raw < max - 0.5) k0 = k;
      if (k0 < 0) { P[0].d = 0; k0 = 0; }   // not even the first can reach the line: it is current from the top
      if (k0 < P.length - 1) {
        const room = Math.max(1, vh - L.offset);
        let s0 = Math.max(P[k0].d, P[k0 + 1].raw - room / 2);
        s0 = Math.min(s0, max - Math.min(max - P[k0].d, room / 2));
        s0 = Math.max(s0, P[k0].d);
        const n = P.length - 1 - k0;
        for (let k = k0 + 1; k < P.length; k++) P[k].d = s0 + ((max - s0) * (k - k0)) / n;
      }
    }
    const cs = getComputedStyle(rootRef.current);
    const cap = mk.a ? parseFloat(getComputedStyle(mk.a).borderTopLeftRadius) || 0 : 0;
    const thick = mk.a ? (L.horizontal ? mk.a.offsetHeight : mk.a.offsetWidth) || 2 : 2;
    const minLen = P.reduce((m, p) => Math.min(m, p.e - p.s), 1e9);
    G.inset = parseFloat(cs.getPropertyValue("--snav-marker-inset")) || 0;
    G.r = Math.max(0, Math.min(cap, thick / 2, (minLen - 2 * G.inset) / 2));
    G.rtl = cs.direction === "rtl";
    G.width = tr.offsetWidth;
    G.P = P;
    G.max = max;
    // the caps' length along the axis
    for (const c of [mk.a, mk.b]) if (c) { if (L.horizontal) { c.style.width = 2 * G.r + "px"; c.style.height = ""; } else { c.style.height = 2 * G.r + "px"; c.style.width = ""; } }
    if (mk.m) { if (L.horizontal) { mk.m.style.width = "100px"; mk.m.style.height = ""; } else { mk.m.style.height = "100px"; mk.m.style.width = ""; } }
  };

  // the place (in section steps, 0 = the first present section) that the proportion rule gives for a scroll position
  const placeAt = (s) => {
    const P = G.P;
    if (P.length < 2 || G.max < 1 || s <= P[0].d) return 0;
    for (let k = P.length - 1; k >= 0; k--) {
      if (s < P[k].d) continue;
      if (k === P.length - 1) return k;
      const span = P[k + 1].d - P[k].d;
      return k + (span > 0 ? clamp((s - P[k].d) / span, 0, 1) : 1);
    }
    return 0;
  };
  // the current section for a scroll position: the last one whose destination has been reached
  const currentAt = (s) => {
    const P = G.P;
    if (!P.length || G.max < 1) return P[0]?.i ?? 0;
    let k = 0;
    for (let j = 0; j < P.length; j++) if (P[j].d <= s + 1) k = j;
    return P[k].i;
  };

  /* ---------- drawing: transforms only */
  const draw = (p) => {
    const P = G.P;
    if (!P.length || !mk.box) return;
    const k = clamp(Math.floor(p), 0, P.length - 1), f = clamp(p - k, 0, 1);
    const A = P[k], B = P[Math.min(k + 1, P.length - 1)];
    const lo = A.s + (B.s - A.s) * f + G.inset, hi = A.e + (B.e - A.e) * f - G.inset;
    const len = Math.max(hi - lo, 2 * G.r);
    const T = L.horizontal ? (v) => `translate3d(${v}px,0,0)` : (v) => `translate3d(0,${v}px,0)`;
    const S = L.horizontal ? (v) => ` scaleX(${v})` : (v) => ` scaleY(${v})`;
    mk.box.style.transform = T(lo);
    if (mk.m) mk.m.style.transform = T(G.r) + S((len - 2 * G.r) / 100);
    if (mk.b) mk.b.style.transform = T(len - 2 * G.r);
    const fl = fillRef.current;
    if (fl) {
      // the part of the rail already read: from the list's start to the marker
      const [a, b] = L.horizontal && G.rtl ? [lo + len, G.width] : [0, lo];
      fl.style.transform = T(a) + S(Math.max(0, b - a) / 100);
    }
    // the row keeps in view the current item and the marker on its way from it (the current item alone if both do not fit)
    if (L.horizontal) keepInView(Math.min(lo, A.s + G.inset), Math.max(lo + len, A.e - G.inset), A.s + G.inset, A.e - G.inset);
  };

  // the horizontal row keeps the marker in view by scrolling itself, never the page
  const keepInView = (a, b, ma, mb) => {
    const row = rowRef.current, tr = trackRef.current;
    if (!row || !tr || row.scrollWidth <= row.clientWidth + 1) return;
    const o = tr.getBoundingClientRect().left - row.getBoundingClientRect().left;
    let pad = Math.min(48, row.clientWidth / 4);
    if (b - a + 2 * (pad + G.inset) > row.clientWidth) { a = ma; b = mb; pad = Math.max(0, Math.min(pad, (row.clientWidth - (b - a)) / 2 - G.inset)); }
    let d = 0;
    if (a + o - G.inset < pad) d = a + o - G.inset - pad;
    else if (b + o + G.inset > row.clientWidth - pad) d = b + o + G.inset - (row.clientWidth - pad);
    if (Math.abs(d) > 0.5) row.scrollLeft += d;
  };
  const fades = () => {
    const row = rowRef.current;
    if (!row) return;
    const max = row.scrollWidth - row.clientWidth, x = Math.abs(row.scrollLeft);
    const atStart = G.rtl ? x >= max - 1 : x <= 1, atEnd = G.rtl ? x <= 1 : x >= max - 1;
    row.style.setProperty("--fs", max > 1 && !atStart ? "24px" : "0px");
    row.style.setProperty("--fe", max > 1 && !atEnd ? "24px" : "0px");
  };

  /* ---------- moving the marker */
  const stopAnim = () => { L.anim?.stop(); L.anim = null; L.animTo = null; };
  const glideTo = (p) => {
    if (L.reduce) { stopAnim(); pos.set(p); return; }
    if (L.anim && L.animTo !== null && Math.abs(L.animTo - p) < 1e-4) return;
    L.animTo = p;
    const a = animate(pos, p, { ...springOf(L.spring), onComplete: () => { if (L.anim === a) { L.anim = null; L.animTo = null; } } });
    L.anim = a;
  };
  const report = (i, reason) => {
    const id = L.flat[i]?.id;
    if (id === undefined || id === L.reported) return;
    L.reported = id;
    if (!L.controlled) setInner(id);
    L.onValueChange?.(id, reason);
  };
  // one frame of a scroll: the marker follows the reader (or keeps chasing, after a spring), the current item follows
  const tick = () => {
    const s = scrollTop();
    const lk = L.lock;
    if (lk) {
      if (Math.abs(s - lk.top) > 1) return;   // still on its way to the press's destination: nothing else is marked
      L.lock = null;
    }
    const p = placeAt(s);
    if (L.anim) glideTo(p);                    // a spring is still running (a press that just arrived, or one interrupted): it chases the page
    else pos.set(p);
    report(currentAt(s), "scroll");
  };
  const release = () => { if (L.lock) { L.lock = null; tick(); } };

  const press = (i) => {
    const k = G.P.findIndex((p) => p.i === i);
    report(i, "press");
    if (k < 0) return;
    const top = G.P[k].d, s = scrollTop();
    const sc = L.scEl === WINDOW ? window : L.scEl;
    if (Math.abs(s - top) > 1) {
      L.lock = { k, top };
      sc?.scrollTo({ top, behavior: L.reduce ? "instant" : "smooth" });
    } else L.lock = null;
    glideTo(k);
  };

  const onPress = (e, i) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // a new tab, a copy: the browser's own
    if (L.off) { e.preventDefault(); return; }
    const el = target(i);
    if (!el) return;   // nothing on the page by that id: let the link do what links do
    e.preventDefault();
    press(i);
    if (L.hash) { try { history.replaceState(history.state, "", e.currentTarget.href); } catch { /* a sandboxed frame */ } }
    if (L.focusTarget) {
      const h = /^H[1-6]$/.test(el.tagName) ? el : el.querySelector("h1,h2,h3,h4,h5,h6") ?? el;
      // a heading is made focusable only for the moment it holds focus: the attribute leaves with the focus
      if (h.tabIndex < 0 && !h.hasAttribute("tabindex")) {
        h.setAttribute("tabindex", "-1");
        h.addEventListener("blur", () => h.removeAttribute("tabindex"), { once: true });
      }
      h.focus({ preventScroll: true });
    }
  };

  /* ---------- wiring */
  const redrawNow = () => {
    measure();
    if (L.lock) {
      const top = G.P[L.lock.k]?.d;
      if (top !== undefined && Math.abs(top - L.lock.top) > 1) {
        L.lock.top = top;
        (L.scEl === WINDOW ? window : L.scEl)?.scrollTo({ top, behavior: L.reduce ? "instant" : "smooth" });
      }
      draw(pos.get());
      return;
    }
    const p = placeAt(scrollTop());
    if (L.anim) glideTo(p);
    else if (pos.get() !== p) pos.set(p);
    else draw(p);
    report(currentAt(scrollTop()), "scroll");
  };
  const fresh = useRef({});
  Object.assign(fresh.current, { draw, tick, release, redrawNow, fades });

  useEffect(() => pos.on("change", (v) => fresh.current.draw(v)), []);

  // measure when the list, the scroller or the layout settings change; the root carries data-ready once measured
  useIsoLayoutEffect(() => {
    if (!scEl) return;
    fresh.current.redrawNow();
    if (!G.ready && G.P.length) { G.ready = true; }
    if (G.P.length) rootRef.current?.setAttribute("data-ready", "");
    fresh.current.fades();
  }, [scEl, flatKey, horizontal, offset]);

  // one observer for size changes: the list, every section, and what the scroller holds
  useEffect(() => {
    if (!scEl || typeof ResizeObserver === "undefined") return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return; }   // observing reports every target once; the layout effect has measured already
      fresh.current.redrawNow();
      fresh.current.fades();
    });
    if (trackRef.current) ro.observe(trackRef.current);
    flat.forEach((_, i) => { const el = target(i); if (el) ro.observe(el); });
    if (scEl === WINDOW) ro.observe(document.body);
    else for (const c of scEl.children) ro.observe(c);
    return () => ro.disconnect();
  }, [scEl, flatKey]);

  // off screen it does no scroll work at all
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // one passive scroll listener, one frame per scroll event; the input that ends a press's hold on the marker
  useEffect(() => {
    if (!scEl || !visible) return;
    const t = scEl === WINDOW ? window : scEl;
    let raf = 0, rraf = 0;
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fresh.current.tick(); }); };
    const onEnd = () => fresh.current.release();
    const free = () => fresh.current.release();
    const onKey = (e) => { if (SCROLL_KEYS.has(e.key) && !e.defaultPrevented) fresh.current.release(); };
    const onDown = (e) => { if (e.target === scEl || (scEl === WINDOW && e.target === document.documentElement)) fresh.current.release(); };
    const onResize = () => { if (!rraf) rraf = requestAnimationFrame(() => { rraf = 0; fresh.current.redrawNow(); fresh.current.fades(); }); };
    t.addEventListener("scroll", onScroll, { passive: true });
    t.addEventListener("scrollend", onEnd);
    t.addEventListener("wheel", free, { passive: true });
    t.addEventListener("touchstart", free, { passive: true });
    t.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    fresh.current.redrawNow();
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(rraf);
      t.removeEventListener("scroll", onScroll);
      t.removeEventListener("scrollend", onEnd);
      t.removeEventListener("wheel", free);
      t.removeEventListener("touchstart", free);
      t.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [scEl, visible, flatKey]);

  useEffect(() => () => { stopAnim(); L.lock = null; }, []);

  if (!flat.length) {
    const Empty = as || "nav";
    return <Empty ref={setRef} className={"ts-snav" + (className ? " " + className : "")} style={style} aria-label={label || undefined} role={Empty === "nav" ? undefined : "navigation"} data-orient={horizontal ? "horizontal" : "vertical"} {...rest} data-disabled={flag(off)} />;
  }

  const link = (f, i) => {
    const on = i === curIdx;
    return (
      <a
        {...f.attrs}
        ref={(el) => { links.current[i] = el; }}
        className="ts-snav__link"
        href={off ? undefined : "#" + f.id}
        role={off ? "link" : undefined}
        aria-disabled={off || undefined}
        aria-current={on ? "location" : undefined}
        data-sub={f.depth ? "" : undefined}
        data-force={forceState === "focus" && on ? "focus" : undefined}
        onClick={(e) => onPress(e, i)}
      >
        <span className="ts-snav__lbl" data-label={typeof f.label === "string" ? f.label : undefined}><span>{f.label}</span></span>
      </a>
    );
  };
  const Tag = as || "nav";

  return (
    <Tag
      ref={setRef}
      role={Tag === "nav" ? undefined : "navigation"}
      aria-label={label || undefined}
      aria-disabled={off || undefined}
      className={"ts-snav" + (className ? " " + className : "")}
      style={style}
      data-orient={horizontal ? "horizontal" : "vertical"}
      {...rest}
      data-disabled={flag(off)}
    >
      <div className="ts-snav__scroll" ref={rowRef} onScroll={horizontal ? fades : undefined}>
        <div className="ts-snav__track" ref={trackRef}>
          <span className="ts-snav__fill" ref={fillRef} aria-hidden="true" />
          <span className="ts-snav__mk" ref={(el) => { mk.box = el; }} aria-hidden="true">
            <span ref={(el) => { mk.a = el; }} />
            <span ref={(el) => { mk.m = el; }} />
            <span ref={(el) => { mk.b = el; }} />
          </span>
          <ul className="ts-snav__list">
            {flat.map((f, i) => (f.depth ? null : (
              <li key={f.id}>
                {link(f, i)}
                {f.kids.length > 0 && <ul className="ts-snav__sub">{f.kids.map((j) => <li key={flat[j].id}>{link(flat[j], j)}</li>)}</ul>}
              </li>
            )))}
          </ul>
        </div>
      </div>
    </Tag>
  );
});

// The sample page is handed to the component by its own file when that file is loaded. Read here, below the
// component, `SectionNav` is the exported component; inside its own function the name is the function, which holds
// no sample.
function sampleOf() { return SectionNav.sample; }
