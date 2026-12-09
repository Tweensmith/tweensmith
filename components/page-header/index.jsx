"use client";
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, typeVar } from "../_shared/theme.jsx";

/**
 * Page Header — the top of a page inside an app: where you are, what this page is, what you can do here.
 *
 * ONE header that the page's own scrolling folds down. There is one heading and one set of actions, always: with
 * sticky="condense" the header becomes a slim bar as the page scrolls under it, and the title in that bar is the
 * same element as the large title, the actions the same buttons (focus, hover and an open menu stay where they are).
 *
 * Where the room goes: the header's box in the page never changes height. It is position: sticky with its top set
 * to `offset` minus D, where D = the header's height minus the bar (the bar is the bottom slice of the header: one
 * row for the title and actions, plus `after` at the very bottom). So the header scrolls up with the page for D px,
 * then its bottom slice stays: the content under it never moves by a pixel, the room is given up by the scroll.
 *
 * The mapping (p = how far the header's top has passed the sticky line, divided by D, 0..1, linear in the scroll):
 * - title: translate(0, p * dy) scale(1 - p * (1 - k)) from its start-top corner, k = bar size / title size, so its
 *   first line's centre travels in a straight line to the bar row's centre. A two-line title's second line is
 *   closed over the same stretch by a clipping frame scaled in y with its content counter-scaled (transforms only);
 *   at p = 1 the title is clamped to one line with an ellipsis, its box held at its open height so nothing moves.
 * - meta: follows the title's end (x by -titleWidth * (1 - k) * p) and centres on the bar row.
 * - actions: never move across; they slide in y to the bar row's centre (or the bar's second row when they sit
 *   under the title in a narrow header).
 * - before: no transform; it fades out exactly as fast as its bottom reaches the sticky line (p = bottom / D).
 * - description and children: squeezed between the moving title row above and `after` below, keeping the ratio of
 *   their two gaps, fading out so they reach 0 just before the gap closes: nothing visible ever overlaps the title
 *   or the actions.
 * - after: nothing at all (it is already where the bar's bottom is). With keepAfter={false} it fades over p 0.5..1.
 * - the bar's background and hairline: 0 until content really passes under the bar, then in over --ph-veil px.
 * Sharp text: the transforms are written with will-change only while the scroller moves (removed on scrollend), so
 * at rest the browser rasterises the title at its final scale: crisp large (identity transform) and crisp in the bar.
 *
 * Driven by the scroll only: one passive scroll listener, one frame per scroll event, nothing at rest, nothing off
 * screen (an IntersectionObserver turns the listener off). One ResizeObserver re-measures the mapping (a title that
 * wraps, actions that load late). Never a timer, never a spring.
 * Reduced motion: the header scrolls whole with the page; near the end (p 0.6..0.8) the open parts fade where they
 * are, and from p 0.8 the title and actions are in the bar, fading in by p = 1. Nothing slides or scales by itself.
 */

const WINDOW = "window";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const resolve = (t) => (t && typeof t === "object" && "current" in t ? t.current : t ?? null);
const present = (x) => x !== undefined && x !== null && x !== false && x !== "";
const r3 = (v) => Math.round(v * 1000) / 1000;
const num = (cs, name, fb) => { const v = parseFloat(cs.getPropertyValue(name)); return Number.isFinite(v) ? v : fb; };
const HAS_SCROLLEND = typeof window !== "undefined" && "onscrollend" in window;

const CSS = `
.ts-phead{--ph-pad-top:20px;--ph-pad-bottom:16px;--ph-pad-x:var(--ts-page-header-pad-x,0px);--ph-bleed:var(--ts-page-header-bleed,0px);
  --ph-gap:var(--ts-page-header-gap,10px);--ph-lead-gap:var(--ts-page-header-lead-gap,6px);--ph-after-gap:var(--ts-page-header-after-gap,14px);--ph-meta-gap:var(--ts-page-header-meta-gap,10px);--ph-actions-gap:var(--ts-page-header-actions-gap,12px);
  --ph-title-size:var(--ts-page-header-title-size,${typeVar("h2", "size")});--ph-title-leading:var(--ts-page-header-title-leading,1.15);--ph-title-weight:var(--ts-page-header-title-weight,680);--ph-title-tracking:var(--ts-page-header-title-tracking,-0.025em);--ph-description-size:var(--ts-page-header-description-size,14.5px);
  --ph-bar-size:var(--ts-page-header-bar-size,17px);--ph-bar-row:56px;--ph-bar-title-row:44px;--ph-row-min:42px;--ph-veil:16px;
  --ph-title-min:var(--ts-page-header-title-min,9rem);--ph-reserve:var(--ts-page-header-reserve,13rem);--ph-under:12px;
  --ph-bar-fill:var(--ts-page-header-bar-fill,var(--ts-bg));--ph-bar-line:var(--ts-page-header-bar-line,var(--ts-line));--ph-divider-line:var(--ts-page-header-divider-line,var(--ts-line));--ph-z:4;
  --ph-offset:0px;--ph-give:0px;--ph-slice:0px;--ph-slice-end:0px;
  --ph-line-h:calc(var(--ph-title-size) * var(--ph-title-leading));
  --ph-row:max(var(--ph-line-h),var(--ph-row-min));
  position:relative;z-index:var(--ph-z);isolation:isolate;box-sizing:border-box;display:block;min-width:0;margin:0;
  padding:var(--ph-pad-top) var(--ph-pad-x) var(--ph-pad-bottom);
  container:ts-phead / inline-size;font-family:var(--ts-font);color:var(--ts-ink);text-align:start}
.ts-phead[data-size=sm]{--ph-title-size:var(--ts-page-header-title-size,${typeVar("h3", "size")});--ph-bar-size:var(--ts-page-header-bar-size,16px)}
.ts-phead[data-size=lg]{--ph-title-size:var(--ts-page-header-title-size,36px);--ph-bar-size:var(--ts-page-header-bar-size,18px)}
.ts-phead.has-after{padding-bottom:0}
.ts-phead[data-sticky=pin],.ts-phead[data-sticky=condense][data-ready]{position:sticky;top:calc(var(--ph-offset) - var(--ph-give))}
.ts-phead[data-divider]{box-shadow:inset 0 -1px 0 var(--ph-divider-line)}
.ts-phead__veil{position:absolute;inset-inline:calc(-1 * var(--ph-bleed));bottom:var(--ph-slice-end);height:var(--ph-slice);z-index:-1;pointer-events:none;
  background:var(--ph-bar-fill);box-shadow:inset 0 -1px 0 var(--ph-bar-line)}
.ts-phead[data-sticky=none] .ts-phead__veil,.ts-phead[data-sticky=condense]:not([data-ready]) .ts-phead__veil{display:none}
.ts-phead[data-sticky=pin] .ts-phead__veil{top:0;bottom:0;height:auto}
.ts-phead__before{margin-bottom:var(--ph-gap);min-width:0}
.ts-phead__row{display:flex;align-items:flex-start;gap:var(--ph-actions-gap);min-width:0}
.ts-phead__head{display:flex;align-items:flex-start;gap:var(--ph-meta-gap);flex:0 1 auto;min-width:0;
  max-width:max(min(var(--ph-title-min),100%),calc(100% - var(--ph-reserve)))}
.ts-phead__head:only-child{max-width:100%}
.ts-phead__tmove{flex:0 1 auto;min-width:min(var(--ph-title-min),100%);margin-top:calc((var(--ph-row) - var(--ph-line-h)) / 2);transform-origin:0 0}
.ts-phead[data-dir=rtl] .ts-phead__tmove{transform-origin:100% 0}
.ts-phead__tclip{overflow:hidden;transform-origin:50% 0}
.ts-phead__title{margin:0;font-size:var(--ph-title-size);line-height:var(--ph-title-leading);font-weight:var(--ph-title-weight);letter-spacing:var(--ph-title-tracking);color:var(--ts-ink);
  overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;transform-origin:50% 0}
.ts-phead[data-cut] .ts-phead__title{-webkit-line-clamp:1}
.ts-phead__meta{display:flex;align-items:center;gap:6px;flex:none;height:var(--ph-line-h);margin-top:calc((var(--ph-row) - var(--ph-line-h)) / 2)}
.ts-phead__actions{flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:8px;min-height:var(--ph-row)}
.ts-phead .ts-phead__actions>.ts-bgrp{flex:0 1 auto}
.ts-phead__lead{margin-top:var(--ph-lead-gap);min-width:0}
.ts-phead__desc{margin:0;font-size:var(--ph-description-size);line-height:1.5;color:var(--ts-ink2);max-width:72ch}
.ts-phead__after{margin-top:var(--ph-after-gap);min-width:0}
.ts-phead [data-gone]{pointer-events:none}
@container ts-phead (max-width:459px){
  .ts-phead__row{flex-wrap:wrap;row-gap:var(--ph-under)}
  .ts-phead__head{max-width:100%}
  .ts-phead__actions{flex:1 1 100%;justify-content:flex-start}
}
@media (max-width:640px),(pointer:coarse){.ts-phead{--ph-bar-row:60px;--ph-row-min:44px}}
@media print{
  .ts-phead,.ts-phead[data-sticky]{position:static !important}
  .ts-phead__veil{display:none}
  .ts-phead__tmove,.ts-phead__tclip,.ts-phead__title,.ts-phead__meta,.ts-phead__actions,.ts-phead__lead,.ts-phead__before,.ts-phead__after{transform:none !important;opacity:1 !important;min-height:0 !important}
  .ts-phead[data-cut] .ts-phead__title{-webkit-line-clamp:2}
}
@media (forced-colors:active){.ts-phead__veil{background:Canvas;box-shadow:inset 0 -1px 0 CanvasText;forced-color-adjust:none}}
`;
registerStyles("ts-page-header", CSS);

/**
 * PageHeader — title, one line of context, the page's actions, room above (before) and below (after). With
 * sticky="condense" the page's scrolling folds it into a slim bar; nothing in it is ever rendered twice.
 */
export const PageHeader = forwardRef(function PageHeader({
  title = "",
  description = "",
  before,
  meta,
  actions,
  after,
  children,
  level = 1,
  sticky = "none",
  offset = 0,
  scroller,
  keepAfter = true,
  divider = false,
  size = "md",
  onCondenseChange,
  label = "",
  demo = false,
  as = "header",
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-page-header", CSS);
  // the sample page is a file of its own, loaded by the gallery and the docs: where it is not loaded, `demo` draws
  // the header from its props like any other
  const Sample = demo ? sampleOf() : null;
  if (Sample) {
    return <>{sheetTag}<Sample ref={ref} {...{ title, description, level, sticky, keepAfter, divider, size, onCondenseChange, label, forceState, className, style, rest }} /></>;
  }
  return <>{sheetTag}<Head ref={ref} {...{ title, description, before, meta, actions, after, children, level, sticky, offset, scroller, keepAfter, divider, size, onCondenseChange, label, as, className, style, rest }} /></>;
});

const Head = forwardRef(function Head({ title, description, before, meta, actions, after, children, level, sticky, offset, scroller, keepAfter, divider, size, onCondenseChange, label, as, className, style, rest }, ref) {
  const reduce = !!useReducedMotion();
  const mode = sticky === "condense" || sticky === "pin" ? sticky : "none";
  const lv = clamp(Math.round(Number(level)) || 1, 1, 6);
  const H = "h" + lv;
  const Tag = as || "header";
  const titleId = useId().replace(/[^\w-]/g, "") + "-title";
  const has = { title: present(title), before: present(before), desc: present(description), lead: present(description) || present(children), meta: present(meta), actions: present(actions), after: present(after) };
  const off = Number(offset) || 0;

  const rootRef = useRef(null);
  const R = useRef({}).current;   // the parts: veil, before, tmove, tclip, title, meta, actions, lead, after
  const L = useRef({ G: null, p: 0, s0: null, told: undefined, wc: false }).current;
  Object.assign(L, { mode, reduce, offset: off, keepAfter, onCondenseChange });
  const setRef = (el) => { rootRef.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };
  const part = (k) => (el) => { R[k] = el; };

  // what scrolls, resolved after render (a ref fills in late)
  const [scEl, setScEl] = useState(null);
  useEffect(() => {
    const s = mode === "none" ? null : scroller == null ? WINDOW : resolve(scroller);
    if (s !== scEl) setScEl(s);
  });

  /* ---------- measuring the open layout and the mapping */
  const measure = () => {
    const root = rootRef.current;
    if (!root || L.mode === "none") { L.G = null; return; }
    root.removeAttribute("data-cut");
    if (R.tmove) R.tmove.style.minHeight = "";
    for (const k of ["tmove", "tclip", "title", "meta", "actions", "lead"]) if (R[k]) { R[k].style.transform = ""; R[k].__t = ""; }
    const rr = root.getBoundingClientRect();
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left - rr.left, r: r.right - rr.left, t: r.top - rr.top, b: r.bottom - rr.top, w: r.width, h: r.height }; };
    const cs = getComputedStyle(root);
    const rtl = cs.direction === "rtl";
    if (rtl) root.setAttribute("data-dir", "rtl"); else root.removeAttribute("data-dir");
    const Hh = rr.height;
    const t = box(R.tmove), m = box(R.meta), a = box(R.actions), b = box(R.before), ld = box(R.lead), af = box(R.after);
    let fs = 28, lh = 32, lines = 1;
    if (R.title) {
      const hcs = getComputedStyle(R.title);
      fs = parseFloat(hcs.fontSize) || fs;
      lh = parseFloat(hcs.lineHeight) || fs * 1.15;
      lines = clamp(Math.round(R.title.offsetHeight / lh), 1, 2);
    }
    const k = Math.min(1, num(cs, "--ph-bar-size", 17) / fs);
    const F = Math.max(1, num(cs, "--ph-veil", 16));
    const under = !!(a && t && a.t >= t.t + lh - 1);   // the actions have a row of their own (a narrow header)
    // the bar: one row for the title and the actions; a narrow header's bar keeps the actions on a second row
    const barRow = under ? num(cs, "--ph-bar-title-row", 44) : Math.max(num(cs, "--ph-bar-row", 56), a ? a.h + 12 : 0);
    const row2 = under ? a.h + 8 : 0;
    const afH = af ? Hh - af.t : 0;
    const slice = barRow + row2 + afH;
    const D = L.mode === "condense" ? Math.max(0, Hh - slice) : 0;
    const sliceTop = Hh - slice;
    const c1 = sliceTop + barRow / 2;
    const G = { H: Hh, D, afH, k, lines, lh, F, t, m, a, b, ld };
    G.dyT = t ? c1 - (lh * k) / 2 - t.t : 0;
    G.dxM = m && t ? (rtl ? 1 : -1) * t.w * (1 - k) : 0;
    G.dyM = m ? c1 - (m.t + m.h / 2) : 0;
    G.dyA = a ? (under ? sliceTop + barRow + row2 / 2 : c1) - (a.t + a.h / 2) : 0;
    G.pB = b && D ? clamp(b.b / D, 0.02, 1) : 1;
    // the lead: squeezed between the movers above it and `after` (or the header's bottom) below it
    if (ld && D) {
      const sy = (p) => (lines > 1 ? 1 - p * (1 - 1 / lines) : 1);
      const above = (p) => Math.max(
        t ? t.t + G.dyT * p + t.h * (1 - p * (1 - k)) * sy(p) : -1e9,
        m ? m.b + G.dyM * p : -1e9,
        a ? a.b + G.dyA * p : -1e9);
      const below = af ? af.t : Hh;
      const a0 = above(0) > -1e8 ? above(0) : ld.t;
      const g0a = Math.max(0, ld.t - a0), g0b = Math.max(0, below - ld.b);
      const ratio = g0a + g0b > 0 ? g0a / (g0a + g0b) : 0.5;
      let pL = 1;
      for (let i = 1; i <= 400; i++) { const p = i / 400; if (below - (above(p) > -1e8 ? above(p) : a0) - ld.h <= 0) { pL = p; break; } }
      pL = clamp(Math.min(pL, Math.max(ld.t / D, 0.05)), 0.02, 1);
      G.pL = pL;
      G.leadY = (p) => { const ab = above(p) > -1e8 ? above(p) : a0; return ab + (below - ab - ld.h) * ratio - ld.t; };
    } else { G.pL = 1; G.leadY = () => 0; }
    L.G = G;
    root.style.setProperty("--ph-give", D + "px");
    root.style.setProperty("--ph-slice", (keepAfterNow() ? slice : barRow + row2) + "px");
    root.style.setProperty("--ph-slice-end", (keepAfterNow() ? 0 : afH) + "px");
    root.setAttribute("data-ready", "");
  };
  const keepAfterNow = () => L.keepAfter !== false;

  /* ---------- drawing: transforms and opacity only */
  const setT = (el, v) => { if (el && el.__t !== v) { el.__t = v; el.style.transform = v; } };
  const setO = (el, v) => {
    if (!el) return;
    v = clamp(v, 0, 1);
    v = v > 0.999 ? 1 : v < 0.001 ? 0 : Math.round(v * 1000) / 1000;
    if (el.__o === v) return;
    el.__o = v;
    el.style.opacity = v === 1 ? "" : String(v);
    if (v === 0) el.setAttribute("data-gone", ""); else el.removeAttribute("data-gone");
  };
  const setCut = (on) => {
    const root = rootRef.current, G = L.G;
    if (!root || !R.tmove) return;
    if (on === root.hasAttribute("data-cut")) return;
    if (on) { R.tmove.style.minHeight = G.t.h + "px"; root.setAttribute("data-cut", ""); }
    else { root.removeAttribute("data-cut"); R.tmove.style.minHeight = ""; }
  };
  const report = (v) => {
    if (v === null) return;
    if (L.told === undefined) { L.told = v; return; }   // the first reading sets where it starts, silently
    if (L.told === v) return;
    L.told = v;
    L.onCondenseChange?.(v);
  };
  const place = (p) => {
    const G = L.G;
    setT(R.tmove, p ? `translate3d(0,${r3(p * G.dyT)}px,0) scale(${Math.round((1 - p * (1 - G.k)) * 1e5) / 1e5})` : "");
    setT(R.meta, p ? `translate3d(${r3(p * G.dxM)}px,${r3(p * G.dyM)}px,0)` : "");
    setT(R.actions, p ? `translate3d(0,${r3(p * G.dyA)}px,0)` : "");
  };
  const travel = (p) => {
    const G = L.G;
    const cut = p >= 1 && G.lines > 1;
    place(p);
    const sy = cut || G.lines < 2 ? 1 : 1 - p * (1 - 1 / G.lines);
    setT(R.tclip, sy === 1 ? "" : `scaleY(${Math.round(sy * 1e5) / 1e5})`);
    setT(R.title, sy === 1 ? "" : `scaleY(${Math.round((1 / sy) * 1e5) / 1e5})`);
    setCut(cut);
    setO(R.tmove, 1); setO(R.meta, 1); setO(R.actions, 1);
    setO(R.before, 1 - p / G.pB);
    if (R.lead) { const q = Math.min(p, G.pL); setT(R.lead, q ? `translate3d(0,${r3(G.leadY(q))}px,0)` : ""); setO(R.lead, 1 - p / (G.pL * 0.9)); }
    setO(R.after, keepAfterNow() ? 1 : (1 - p) / 0.5);
  };
  // reduced motion: whole and in place until p 0.6, faded where it is by 0.8, then the bar, in place, by opacity
  const still = (p) => {
    const G = L.G;
    const bar = p >= 0.8;
    setT(R.tclip, ""); setT(R.title, ""); setT(R.lead, "");
    const cross = (e) => (e ? clamp((e.b - G.D * p) / Math.max(1, e.h), 0, 1) : 1);
    const out = clamp((0.8 - p) / 0.2, 0, 1);
    if (bar) {
      place(1);
      const inA = clamp((p - 0.8) / 0.2, 0, 1);
      setO(R.tmove, inA); setO(R.meta, inA); setO(R.actions, inA);
      setO(R.before, 0); setO(R.lead, 0);
      setO(R.after, keepAfterNow() ? 1 : 0);
    } else {
      place(0);
      setO(R.tmove, Math.min(out, cross(G.t))); setO(R.meta, Math.min(out, cross(G.m))); setO(R.actions, Math.min(out, cross(G.a)));
      setO(R.before, Math.min(out, cross(G.b))); setO(R.lead, Math.min(out, cross(G.ld)));
      setO(R.after, keepAfterNow() ? 1 : out);
    }
    setCut(p >= 1 && G.lines > 1);
  };
  const draw = (p, past) => {
    const G = L.G;
    if (!G) return;
    L.p = p;
    const cond = L.mode === "condense" && G.D >= 1;
    const veil = cond ? (past - G.D - (keepAfterNow() ? 0 : G.afH)) / G.F : past / G.F;
    setO(R.veil, L.mode === "none" ? 0 : veil);
    if (!cond) { report(L.mode === "none" ? null : past > 0.5); return; }
    if (L.reduce) still(p); else travel(p);
    report(p >= 1 ? true : p <= 0 ? false : null);
  };

  // one frame of a scroll: read the scroll and two rectangles, then write
  const tick = () => {
    const G = L.G, root = rootRef.current, sc = L.scEl;
    if (!G || !root || !sc) return;
    const win = sc === WINDOW;
    const s = win ? window.scrollY : sc.scrollTop;
    const edge = win ? 0 : sc.getBoundingClientRect().top + sc.clientTop;
    const top = root.getBoundingClientRect().top - edge;
    const line = L.offset;
    if (L.s0 === null || top > line - G.D + 0.5) L.s0 = s + top - line;   // not stuck yet: where the top meets the line
    let p = G.D >= 1 ? clamp((line - top) / G.D, 0, 1) : 0;
    if (p > 0.9995) p = 1; else if (p < 0.0005) p = 0;
    draw(p, s - L.s0);
  };
  const promote = (on) => {
    if (on === L.wc) return;
    L.wc = on;
    for (const k of ["tmove", "meta", "actions", "lead"]) if (R[k]) R[k].style.willChange = on ? "transform, opacity" : "";
    for (const k of ["before", "after", "veil"]) if (R[k]) R[k].style.willChange = on ? "opacity" : "";
  };
  const fresh = useRef({});
  Object.assign(fresh.current, { measure, tick, promote });
  L.scEl = scEl;

  // measure on every render (a new title, new actions) and draw where the scroll is; a no-op without sticky
  useIsoLayoutEffect(() => {
    if (!scEl || mode === "none") return;
    fresh.current.measure();
    fresh.current.tick();
  });
  useEffect(() => {
    if (mode !== "none") return;
    const root = rootRef.current;
    if (root) { root.removeAttribute("data-ready"); root.removeAttribute("data-cut"); }
    for (const k of ["tmove", "tclip", "title", "meta", "actions", "lead"]) if (R[k]) { R[k].style.transform = ""; R[k].__t = ""; }
    for (const k of ["tmove", "meta", "actions", "before", "lead", "after", "veil"]) if (R[k]) { R[k].style.opacity = ""; R[k].__o = 1; R[k].removeAttribute("data-gone"); }
    if (R.tmove) R.tmove.style.minHeight = "";
    L.G = null;
  }, [mode]);

  // one observer for its own size: the header and each part (a title that wraps, actions that arrive late)
  useEffect(() => {
    if (!scEl || mode === "none" || typeof ResizeObserver === "undefined") return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return; }   // the first report repeats what the layout effect measured
      fresh.current.measure();
      fresh.current.tick();
    });
    for (const el of [rootRef.current, R.tmove, R.meta, R.actions, R.before, R.lead, R.after]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [scEl, mode, has.title, has.meta, has.actions, has.before, has.lead, has.after]);

  // off screen it does no scroll work at all
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || mode === "none" || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [mode]);

  // one passive scroll listener, one frame per scroll event; will-change only while the scroller moves
  useEffect(() => {
    if (!scEl || !visible || mode === "none") return;
    const t = scEl === WINDOW ? window : scEl;
    let raf = 0, rraf = 0;
    const onScroll = () => {
      if (HAS_SCROLLEND && L.mode === "condense") fresh.current.promote(true);
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; fresh.current.tick(); });
    };
    const onEnd = () => { fresh.current.promote(false); };
    const onResize = () => { if (!rraf) rraf = requestAnimationFrame(() => { rraf = 0; fresh.current.measure(); fresh.current.tick(); }); };
    t.addEventListener("scroll", onScroll, { passive: true });
    t.addEventListener("scrollend", onEnd, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    fresh.current.tick();
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(rraf);
      t.removeEventListener("scroll", onScroll);
      t.removeEventListener("scrollend", onEnd);
      window.removeEventListener("resize", onResize);
      fresh.current.promote(false);
    };
  }, [scEl, visible, mode]);

  // focus that lands in a part the bar has faded (a breadcrumb, a link in the description) opens the header
  const onFocus = (e) => {
    if (L.mode !== "condense" || !L.G || L.p <= 0.001 || L.s0 === null) return;
    const faded = [R.before, R.lead, keepAfterNow() ? null : R.after].some((el) => el && el.contains(e.target));
    if (!faded) return;
    const sc = L.scEl === WINDOW ? window : L.scEl;
    sc?.scrollTo({ top: Math.max(0, L.s0), behavior: L.reduce ? "instant" : "smooth" });
  };

  return (
    <Tag
      ref={setRef}
      className={"ts-phead" + (has.after ? " has-after" : "") + (className ? " " + className : "")}
      style={{ "--ph-offset": off + "px", ...style }}
      data-sticky={mode}
      data-size={size === "sm" || size === "lg" ? size : undefined}
      data-divider={divider ? "" : undefined}
      aria-label={label || undefined}
      onFocus={onFocus}
      {...rest}
    >
      <div className="ts-phead__veil" ref={part("veil")} aria-hidden="true" />
      {has.before && <div className="ts-phead__before" ref={part("before")}>{before}</div>}
      <div className="ts-phead__row">
        <div className="ts-phead__head">
          {has.title && (
            <div className="ts-phead__tmove" ref={part("tmove")}>
              <div className="ts-phead__tclip" ref={part("tclip")}>
                <H className="ts-phead__title" id={titleId} ref={part("title")}>{title}</H>
              </div>
            </div>
          )}
          {has.meta && <div className="ts-phead__meta" ref={part("meta")}>{meta}</div>}
        </div>
        {has.actions && <div className="ts-phead__actions" ref={part("actions")}>{actions}</div>}
      </div>
      {has.lead && (
        <div className="ts-phead__lead" ref={part("lead")}>
          {has.desc && <div className="ts-phead__desc">{description}</div>}
          {children}
        </div>
      )}
      {has.after && <div className="ts-phead__after" ref={part("after")}>{after}</div>}
    </Tag>
  );
});

// The sample page is handed to the component by its own file when that file is loaded. Read here, below the component,
// `PageHeader` is the exported component; inside its own function the name is the function, which holds no sample.
function sampleOf() { return PageHeader.sample; }
