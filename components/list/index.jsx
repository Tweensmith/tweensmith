"use client";
import { createContext, forwardRef, useContext, useEffect, useId, useRef } from "react";
import { animate, useMotionValue } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, useLink, flag, itemAttrs, typeVar } from "../_shared/theme.jsx";

/**
 * List — the plain list an app is made of, and its sibling, the description list.
 *
 * The row is the unit. A row with `href` or `onPress` is ONE target: a real <a> or <button> that is the row itself
 * (it holds the leading mark, the title, the line under it and the meta, and spans the whole row, the trailing
 * column included). Whatever sits in `trailing` is a sibling of that target placed over its end, never inside it:
 * a press on the trailing control reaches only the control, a press anywhere else reaches only the row.
 *
 * Parts line up across rows without a table: the list is one CSS grid whose columns are shared by every row
 * (subgrid). The leading column is as wide as the widest leading mark in the list and zero when no row has one, so
 * every title starts on one vertical line; the meta and trailing columns are as wide as their widest cell, so the
 * meta of every row ends on one line whether or not that row has a trailing control.
 *
 * One highlight for the whole list glides to the row under the pointer and to the row with keyboard focus: one
 * element of three pieces (two rounded caps and a middle that scales) drawn with transforms inside a group whose
 * opacity carries the fill, so the pieces overlap without a seam and the corners never stretch. It appears in place,
 * travels on a named spring, fades where it is, dips under a press. The dividers it touches step back.
 *
 * Text in a target row can still be selected by dragging: a drag that starts on a row starts a real selection from
 * the point pressed to the pointer (the browser's own selection, set from the caret under each point), and the
 * click that ends such a drag does not press the row.
 *
 * Event-driven: nothing runs while the pointer is still or outside, one ResizeObserver per list keeps the resting
 * highlight on its row, and nothing is left after unmount.
 */

// The kit's named springs (tokens.json motion.springs): the one place a spring is taken by its name.
const SPRINGS = {
  snappy: { stiffness: 420, damping: 34 },
  settle: { stiffness: 220, damping: 24 },
  soft: { stiffness: 120, damping: 18 },
  entrance: { stiffness: 90, damping: 16 },
  playful: { stiffness: 90, damping: 9 },
};
const springOf = (name, fine = false) => ({ type: "spring", ...(SPRINGS[name] ?? SPRINGS.snappy), restDelta: fine ? 0.001 : 0.05, restSpeed: fine ? 0.01 : 2 });
const FADE_IN = { duration: 0.12, ease: "easeOut" };
const FADE_OUT = { duration: 0.18, ease: "easeOut" };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const CSS = `
.ts-list{--list-pad-x:var(--ts-list-pad-x,12px);--list-gap:var(--ts-list-gap,12px);--list-pad-y:var(--ts-list-pad-y,11px);--list-row-height:var(--ts-list-row-height,56px);--list-title-size:var(--ts-list-title-size,14.5px);--list-description-size:var(--ts-list-description-size,${typeVar("small", "size")});--list-meta-size:var(--ts-list-meta-size,13px);
  --list-divider:var(--ts-list-divider,1px);--list-divider-line:var(--ts-list-divider-line,var(--ts-line));--list-marker-fill:var(--ts-list-marker-fill,var(--ts-accent));
  --list-highlight-fill:var(--ts-list-highlight-fill,var(--ts-ink));--list-hl-alpha:.065;--list-hl-press-alpha:.115;--list-highlight-radius:var(--ts-list-highlight-radius,var(--ts-radius-md));--list-hl-inset:0px;--list-dip:var(--ts-list-dip,2px);
  position:relative;isolation:isolate;display:block;box-sizing:border-box;min-width:0;font-family:var(--ts-font);color:var(--ts-ink);-webkit-tap-highlight-color:transparent}
[data-ts-mode=dark] .ts-list{--list-hl-alpha:.075;--list-hl-press-alpha:.12}
.ts-list[data-size=sm]{--list-pad-x:var(--ts-list-pad-x,10px);--list-gap:var(--ts-list-gap,10px);--list-pad-y:var(--ts-list-pad-y,8px);--list-row-height:var(--ts-list-row-height,44px);--list-title-size:var(--ts-list-title-size,13.5px);--list-description-size:var(--ts-list-description-size,12.5px);--list-meta-size:var(--ts-list-meta-size,12.5px)}
.ts-list[data-size=sm][data-density=compact]{--list-pad-y:var(--ts-list-pad-y,4px);--list-row-height:var(--ts-list-row-height,34px)}
.ts-list[data-size=md][data-density=compact]{--list-pad-y:var(--ts-list-pad-y,6px);--list-row-height:var(--ts-list-row-height,42px)}
.ts-list[data-size=lg]{--list-pad-x:var(--ts-list-pad-x,16px);--list-gap:var(--ts-list-gap,14px);--list-pad-y:var(--ts-list-pad-y,14px);--list-row-height:var(--ts-list-row-height,68px);--list-title-size:var(--ts-list-title-size,${typeVar("h5", "size")});--list-description-size:var(--ts-list-description-size,${typeVar("body", "size")});--list-meta-size:var(--ts-list-meta-size,14px)}
.ts-list[data-size=lg][data-density=compact]{--list-pad-y:var(--ts-list-pad-y,9px);--list-row-height:var(--ts-list-row-height,52px)}
.ts-list__ul{display:grid;grid-template-columns:[edge-s] var(--list-pad-x) [lead] auto [text] minmax(0,1fr) [meta] auto [trail] auto [pad-e] var(--list-pad-x) [edge-e];
  margin:0;padding:0;list-style:none;min-width:0}
.ts-list__ul[data-ordered]{counter-reset:ts-list}
.ts-list__row{position:relative;grid-column:edge-s/edge-e;display:grid;grid-template-columns:subgrid;min-width:0;margin:0;padding:0;counter-increment:ts-list}
.ts-list__hit,.ts-list__body{position:relative;grid-column:edge-s/edge-e;grid-row:1;display:grid;grid-template-columns:subgrid;align-items:center;box-sizing:border-box;
  min-width:0;min-height:var(--list-row-height);padding-block:var(--list-pad-y)}
.ts-list__hit{appearance:none;-webkit-appearance:none;margin:0;border:0;border-radius:0;background:none;font:inherit;color:inherit;text-align:start;text-decoration:none;
  cursor:pointer;outline:none;user-select:text;-webkit-user-select:text;-webkit-user-drag:none;touch-action:manipulation}
.ts-list__hit::after{content:"";position:absolute;inset-block:0;inset-inline:var(--list-hl-inset);border-radius:var(--list-highlight-radius);pointer-events:none}
.ts-list__hit:focus-visible::after,.ts-list__hit[data-force=focus]::after{outline:2px solid var(--ts-focus);outline-offset:-2px}
.ts-list__lead{grid-column:lead;display:flex;align-items:center;padding-inline-end:var(--list-gap);color:var(--ts-ink2)}
.ts-list__num::before{content:counter(ts-list) ".";min-width:2ch;font-size:var(--list-meta-size);font-variant-numeric:tabular-nums;text-align:end;color:var(--ts-ink3)}
.ts-list__text{grid-column:text;display:flex;flex-direction:column;gap:2px;min-width:0}
.ts-list__title{display:block;font-size:var(--list-title-size);font-weight:560;line-height:1.35;letter-spacing:-0.01em;color:var(--ts-ink);overflow-wrap:anywhere}
.ts-list__desc{display:block;font-size:var(--list-description-size);line-height:1.4;color:var(--ts-ink2);overflow-wrap:anywhere}
.ts-list__extra{display:block;margin-top:6px;min-width:0}
.ts-list__row[data-lines="1"] .ts-list__title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-list__row[data-lines="2"] .ts-list__title,.ts-list__row:not([data-lines=wrap]) .ts-list__desc{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.ts-list__meta{grid-column:meta;justify-self:end;padding-inline-start:var(--list-gap);font-size:var(--list-meta-size);line-height:1.35;color:var(--ts-ink2);
  font-variant-numeric:tabular-nums;white-space:nowrap;text-align:end}
.ts-list__trail{grid-column:trail;grid-row:1;z-index:1;align-self:center;justify-self:end;display:flex;align-items:center;gap:8px;padding-inline-start:var(--list-gap);pointer-events:none}
div.ts-list__trail>*{pointer-events:auto}
.ts-list__row[data-current] .ts-list__title{font-weight:650}
.ts-list__row[data-current]::after{content:"";position:absolute;grid-column:edge-s;grid-row:1;top:30%;bottom:30%;inset-inline-start:max(2px,calc(var(--list-hl-inset) + 2px));width:3px;
  border-radius:3px;background:var(--list-marker-fill);pointer-events:none}
.ts-list__row[data-disabled] .ts-list__hit,.ts-list__row[data-disabled] .ts-list__body{cursor:not-allowed;opacity:.45}
/* dividers: one hairline at the top of every row but the first, so none at the ends and never two */
.ts-list__row+.ts-list__row::before{content:"";position:absolute;grid-column:edge-s/edge-e;grid-row:1;top:0;left:0;right:0;height:0;
  border-top:var(--list-divider) solid var(--list-divider-line);pointer-events:none;transition:opacity .1s ease}
.ts-list[data-dividers=inset] .ts-list__row+.ts-list__row::before{grid-column:text/edge-e}
.ts-list[data-dividers=none] .ts-list__row::before{content:none}
.ts-list__row[data-step]::before{opacity:0}
/* the highlight: one group whose opacity carries the fill; three opaque pieces inside overlap without a seam */
.ts-list__hl{position:absolute;top:0;inset-inline:var(--list-hl-inset);height:0;z-index:-1;pointer-events:none;opacity:0;transform-origin:50% 0}
.ts-list__fill{position:absolute;inset:0;opacity:var(--list-hl-alpha);transition:opacity .12s ease}
.ts-list[data-pressing] .ts-list__fill{opacity:var(--list-hl-press-alpha)}
.ts-list__fill>i{position:absolute;left:0;right:0;top:0;display:block;background:var(--list-highlight-fill);transform-origin:50% 0}
.ts-list__fill>i:nth-child(odd){height:calc(var(--list-highlight-radius) * 2);border-radius:var(--list-highlight-radius)}
.ts-list__fill>i:nth-child(2){height:100px}
.ts-list[data-moving] .ts-list__hl,.ts-list[data-moving] .ts-list__fill>i{will-change:transform}
@media (max-width:640px),(pointer:coarse){.ts-list__hit,.ts-list__body{min-height:max(44px,var(--list-row-height))}}
@media (prefers-reduced-motion:reduce){.ts-list__row::before,.ts-list__fill{transition:none}}
@media print{.ts-list__hl{display:none}.ts-list__row[data-step]::before{opacity:1;transition:none}
  .ts-list__row+.ts-list__row::before{border-top-color:color-mix(in srgb,currentColor 30%,transparent)}}
@media (forced-colors:active){.ts-list__hl{display:none}
  .ts-list__row[data-hl]{outline:2px solid Highlight;outline-offset:-2px}
  .ts-list__row[data-step]::before{opacity:1;transition:none}
  .ts-list__row+.ts-list__row::before{border-top-color:GrayText}
  .ts-list__row[data-current]::after{background:Highlight;forced-color-adjust:none}
  .ts-list__hit:focus-visible::after{outline-color:CanvasText}}

.ts-dlist{--dlist-term-share:var(--ts-description-list-term-share,40%);--dlist-gap:var(--ts-description-list-gap,20px);--dlist-pad-y:var(--ts-description-list-pad-y,10px);--dlist-term-size:var(--ts-description-list-term-size,13.5px);--dlist-value-size:var(--ts-description-list-value-size,${typeVar("body", "size")});--dlist-hint-size:var(--ts-description-list-hint-size,${typeVar("caption", "size")});--dlist-total-size:var(--ts-description-list-total-size,16px);
  --dlist-divider:var(--ts-description-list-divider,1px);--dlist-divider-line:var(--ts-description-list-divider-line,var(--ts-line));--dlist-total-rule:color-mix(in srgb,var(--ts-ink) 50%,transparent);
  display:grid;grid-template-columns:fit-content(var(--dlist-term-share)) minmax(0,1fr);box-sizing:border-box;min-width:0;margin:0;padding:0;
  font-family:var(--ts-font);color:var(--ts-ink)}
.ts-dlist[data-size=sm]{--dlist-gap:var(--ts-description-list-gap,16px);--dlist-pad-y:var(--ts-description-list-pad-y,8px);--dlist-term-size:var(--ts-description-list-term-size,12.5px);--dlist-value-size:var(--ts-description-list-value-size,${typeVar("small", "size")});--dlist-hint-size:var(--ts-description-list-hint-size,11.5px);--dlist-total-size:var(--ts-description-list-total-size,14.5px)}
.ts-dlist[data-size=lg]{--dlist-gap:var(--ts-description-list-gap,24px);--dlist-pad-y:var(--ts-description-list-pad-y,13px);--dlist-term-size:var(--ts-description-list-term-size,15px);--dlist-value-size:var(--ts-description-list-value-size,${typeVar("lead", "size")});--dlist-hint-size:var(--ts-description-list-hint-size,${typeVar("small", "size")});--dlist-total-size:var(--ts-description-list-total-size,19px)}
.ts-dlist[data-density=compact]{--dlist-pad-y:var(--ts-description-list-pad-y,5px)}
.ts-dlist>div{display:contents}
.ts-dlist>dt,.ts-dlist>div>dt{grid-column:1;margin:0;padding-block:var(--dlist-pad-y);font-size:var(--dlist-term-size);line-height:1.4;color:var(--ts-ink2);overflow-wrap:anywhere;min-width:0}
.ts-dlist>dd,.ts-dlist>div>dd{grid-column:2;margin:0;padding-block:var(--dlist-pad-y);padding-inline-start:var(--dlist-gap);font-size:var(--dlist-value-size);line-height:1.45;
  font-weight:500;color:var(--ts-ink);overflow-wrap:anywhere;min-width:0}
.ts-dlist__hint{display:block;margin-top:2px;font-size:var(--dlist-hint-size);line-height:1.35;color:var(--ts-ink3)}
.ts-dlist[data-align=between]>dd,.ts-dlist[data-align=between]>div>dd{text-align:end;font-variant-numeric:tabular-nums}
.ts-dlist[data-dividers=full]>:is(dt,dd),.ts-dlist[data-dividers=full]>div>:is(dt,dd){border-top:var(--dlist-divider) solid var(--dlist-divider-line)}
.ts-dlist[data-dividers=full]>dt:first-child,.ts-dlist[data-dividers=full]>dt:first-child+dd,.ts-dlist[data-dividers=full]>div:first-child>:is(dt,dd){border-top:0}
.ts-dlist>[data-total],.ts-dlist>div>[data-total]{border-top:var(--dlist-divider) solid var(--dlist-total-rule);padding-top:calc(var(--dlist-pad-y) + 4px);font-weight:650;color:var(--ts-ink)}
.ts-dlist>dd[data-total],.ts-dlist>div>dd[data-total]{font-size:var(--dlist-total-size);letter-spacing:-0.01em}
.ts-dlist[data-stacked]>dt,.ts-dlist[data-stacked]>div>dt{grid-column:1/-1;padding-bottom:2px}
.ts-dlist[data-stacked]>dd,.ts-dlist[data-stacked]>div>dd{grid-column:1/-1;padding-inline-start:0;padding-top:0;border-top:0}
@media print{.ts-dlist>:is(dt,dd),.ts-dlist>div>:is(dt,dd){border-top-color:color-mix(in srgb,currentColor 30%,transparent)}}
@media (forced-colors:active){.ts-dlist>:is(dt,dd),.ts-dlist>div>:is(dt,dd){border-top-color:GrayText}.ts-dlist>[data-total],.ts-dlist>div>[data-total]{border-top-color:CanvasText}}
`;
registerStyles("ts-list", CSS);

/* ------------------------------------------------------------------------------------------------ the parts */

const ListContext = createContext(null);

// where the caret is under a point, as a node and an offset (the standard call first, the older one second)
function caretAt(x, y) {
  if (typeof document === "undefined") return null;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    return p && p.offsetNode ? { node: p.offsetNode, offset: p.offset } : null;
  }
  if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  }
  return null;
}
const elOf = (n) => (n && n.nodeType === 3 ? n.parentElement : n);

/**
 * ListRow — one row of a List. With `href` it is a link, with `onPress` a button, and the link or button is the
 * whole row; `trailing` sits beside it, never inside it. Without either it is plain content.
 */
export const ListRow = forwardRef(function ListRow({
  leading,
  title,
  description,
  meta,
  trailing,
  children,
  href,
  target,
  rel,
  onPress,
  current = false,
  disabled = false,
  lines = 1,
  linkAs,
  className,
  style,
  ...rest
}, ref) {
  const ctx = useContext(ListContext);
  const Link = useLink(linkAs ?? ctx?.linkAs);
  const uid = useId().replace(/[^\w-]/g, "");
  const off = !!disabled || !!ctx?.disabled;
  const isLink = href !== undefined && href !== null;
  const isTarget = isLink || typeof onPress === "function";
  const numbered = !!ctx?.ordered && (leading === undefined || leading === null);
  const has = (v) => v !== undefined && v !== null && v !== false && v !== "";
  const tid = uid + "-t", did = uid + "-d", mid = uid + "-m";
  const ln = lines === 2 || lines === "2" ? "2" : lines === "wrap" ? "wrap" : "1";

  const content = (
    <>
      {has(leading) ? <span className="ts-list__lead">{leading}</span> : numbered ? <span className="ts-list__lead ts-list__num" aria-hidden="true" /> : null}
      <span className="ts-list__text">
        {has(title) && <span id={tid} className="ts-list__title">{title}</span>}
        {has(description) && <span id={did} className="ts-list__desc">{description}</span>}
        {has(children) && <span className="ts-list__extra">{children}</span>}
      </span>
      {has(meta) && <span id={mid} className="ts-list__meta">{meta}</span>}
    </>
  );

  let body;
  if (isTarget) {
    const describedBy = [has(description) ? did : null, has(meta) ? mid : null].filter(Boolean).join(" ") || undefined;
    const common = {
      className: "ts-list__hit",
      "aria-labelledby": has(title) ? tid : undefined,
      "aria-describedby": has(title) ? describedBy : undefined,
      "aria-current": current ? (isLink ? "page" : "true") : undefined,
    };
    // a disabled row has no href, which an app's router link may refuse, so it is a plain <a>
    const Tag = off ? "a" : Link;
    body = isLink ? (
      <Tag
        {...common}
        href={off ? undefined : href}
        target={off ? undefined : target}
        rel={rel ?? (target === "_blank" ? "noopener noreferrer" : undefined)}
        role={off ? "link" : undefined}
        aria-disabled={off || undefined}
        draggable={false}
        onClick={(e) => {
          if (off) { e.preventDefault(); return; }
          // a new tab, a new window, a download: the browser's own, and not a press of the row
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button !== undefined && e.button !== 0)) return;
          onPress?.(e);
        }}
      >{content}</Tag>
    ) : (
      <button {...common} type="button" disabled={off} onClick={(e) => onPress?.(e)}>{content}</button>
    );
  } else {
    body = <div className="ts-list__body">{content}</div>;
  }

  return (
    <li
      ref={ref}
      className={"ts-list__row" + (className ? " " + className : "")}
      style={style}
      data-target={isTarget ? "" : undefined}
      data-lines={ln}
      aria-current={current && !isTarget ? "true" : undefined}
      {...rest}
      data-current={flag(current)}
      data-disabled={flag(off)}
    >
      {body}
      {has(trailing) && <div className="ts-list__trail">{trailing}</div>}
    </li>
  );
});

/**
 * List — rows that line up, one highlight that travels between them, honest dividers.
 * A real <ul> (an <ol> with `ordered`) of <li> inside a wrapper that also holds the highlight.
 */
export const List = forwardRef(function List({
  children,
  items,
  ordered = false,
  dividers = "inset",
  density = "comfortable",
  size = "md",
  highlight = true,
  spring = "snappy",
  label = "",
  disabled = false,
  linkAs,
  demo = false,
  as = "div",
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-list", CSS);
  const hasRows = (Array.isArray(items) && items.length > 0) || (children !== undefined && children !== null && children !== false);
  // the sample page is a file of its own, loaded by the gallery and the docs: where it is not loaded, `demo`
  // changes nothing
  const Sample = demo && !hasRows ? sampleOf() : null;
  if (Sample) {
    return <>{sheetTag}<Sample ref={ref} className={className} style={style} rest={rest} {...{ ordered, dividers, density, size, highlight, spring, label, disabled, as, forceState }} /></>;
  }
  return <>{sheetTag}<Rows ref={ref} {...{ children, items, ordered, dividers, density, size, highlight, spring, label, disabled, linkAs, as, forceState, className, style, rest }} /></>;
});

const Rows = forwardRef(function Rows({ children, items, ordered, dividers, density, size, highlight, spring, label, disabled, linkAs, as, forceState, className, style, rest }, ref) {
  const reduce = !!useReducedMotion();
  const off = !!disabled || forceState === "disabled";
  const hlOn = !!highlight;

  const rootRef = useRef(null);
  const ulRef = useRef(null);
  const hlRef = useRef(null);
  const pcRef = useRef([]);
  const y0 = useMotionValue(0);
  const y1 = useMotionValue(0);
  const op = useMotionValue(0);
  const dip = useMotionValue(0);
  // everything the handlers read, kept fresh each render; the geometry measured from the rows
  const L = useRef({ idx: -1, hover: null, focus: null, last: "pointer", opTo: 0, anims: {}, pressed: false, sel: null, touch: null, swallow: null, forced: false, dirty: true, stepped: new Set(), hlRow: null }).current;
  const G = useRef({ rows: [], tops: [], hs: [], lo: 0, hi: 0, r: 0, dip: 0 }).current;
  Object.assign(L, { reduce, spring, hlOn, off });

  const setRoot = (el) => { rootRef.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };

  /* ---------- measuring: the rows' boxes, from the list's own corner */
  const measure = () => {
    const ul = ulRef.current, hl = hlRef.current;
    if (!ul) return;
    // fractional boxes from the wrapper's own corner (offsetTop rounds, and the highlight must rest exactly on its row);
    // a transform on an ancestor scales both rects alike, so the ratio puts the numbers back in the list's own pixels
    const rows = Array.from(ul.children);
    const o = rootRef.current.getBoundingClientRect();
    // (offsetHeight is rounded, so a ratio within 1% of 1 is rounding, not a transform)
    const k0 = rootRef.current.offsetHeight ? o.height / rootRef.current.offsetHeight || 1 : 1;
    const k = Math.abs(k0 - 1) > 0.01 ? k0 : 1;
    const u = ul.getBoundingClientRect();
    G.rows = rows;
    const boxes = rows.map((r) => r.getBoundingClientRect());
    G.tops = boxes.map((b) => (b.top - o.top) / k);
    G.hs = boxes.map((b) => b.height / k);
    G.lo = (u.top - o.top) / k;
    G.hi = (u.bottom - o.top) / k;
    if (hl && pcRef.current[0]) {
      const cs = getComputedStyle(rootRef.current);
      G.dip = parseFloat(cs.getPropertyValue("--list-dip")) || 0;
      const cr = parseFloat(getComputedStyle(pcRef.current[0]).borderTopLeftRadius) || 0;
      const minH = G.hs.reduce((m, h) => (h > 0 ? Math.min(m, h) : m), 1e9);
      G.r = Math.max(0, Math.min(cr, (minH === 1e9 ? 0 : minH) / 2 - G.dip));
      for (const k of [0, 2]) { const c = pcRef.current[k]; if (c) { c.style.height = 2 * G.r + "px"; c.style.borderRadius = G.r + "px"; } }
    }
    L.dirty = false;
  };

  /* ---------- drawing: transforms and opacity only */
  const steps = (t, b) => {
    // the dividers the highlight touches step back: a divider is the top edge of a row (the first row has none)
    const want = new Set();
    if (t !== null) for (let i = 1; i < G.tops.length; i++) if (G.tops[i] >= t - 1.5 && G.tops[i] <= b + 1.5) want.add(i);
    for (const i of L.stepped) if (!want.has(i)) G.rows[i]?.removeAttribute("data-step");
    for (const i of want) if (!L.stepped.has(i)) G.rows[i]?.setAttribute("data-step", "");
    L.stepped = want;
  };
  const draw = () => {
    const hl = hlRef.current, pc = pcRef.current;
    if (!hl || !pc[1]) return;
    const o = op.get();
    hl.style.opacity = String(Math.round(o * 1000) / 1000);
    let t = clamp(y0.get(), G.lo, G.hi), b = clamp(y1.get(), G.lo, G.hi);
    if (b < t) b = t;
    const d = L.reduce ? 0 : clamp(dip.get(), 0, 1.2);
    const inset = d * G.dip;
    const raw = [t, b];
    t += inset; b -= inset;
    const r = G.r;
    if (b - t < 2 * r) { const c = (t + b) / 2; t = c - r; b = c + r; }
    const h = b - t;
    const w = hl.offsetWidth || 1;
    hl.style.transform = `translate3d(0,${t}px,0)` + (d > 0.0005 ? ` scaleX(${1 - (2 * inset * 1.5) / w})` : "");
    pc[1].style.transform = `translate3d(0,${r}px,0) scaleY(${Math.max(0, h - 2 * r) / 100})`;
    pc[2].style.transform = `translate3d(0,${h - 2 * r}px,0)`;
    steps(o > 0.02 ? raw[0] : null, raw[1]);
  };

  /* ---------- moving */
  const run = (mv, to, opts, key) => {
    L.anims[key]?.stop();
    const root = rootRef.current;
    const a = animate(mv, to, { ...opts, onComplete: () => { if (L.anims[key] === a) { delete L.anims[key]; if (!Object.keys(L.anims).length) root?.removeAttribute("data-moving"); } } });
    L.anims[key] = a;
    root?.setAttribute("data-moving", "");
  };
  const halt = (key, mv, v) => { L.anims[key]?.stop(); delete L.anims[key]; if (v !== undefined) mv.set(v); if (!Object.keys(L.anims).length) rootRef.current?.removeAttribute("data-moving"); };
  const fade = (to, instant) => {
    L.opTo = to;
    if (instant || L.reduce) { halt("op", op, to); return; }
    run(op, to, to > op.get() ? FADE_IN : FADE_OUT, "op");
  };
  const mark = (row) => {
    if (L.hlRow === row) return;
    L.hlRow?.removeAttribute("data-hl");
    L.hlRow = row;
    row?.setAttribute("data-hl", "");
  };
  const moveTo = (i, instant = false) => {
    const appear = op.get() < 0.05 || L.opTo === 0 && op.get() < 0.5;
    if (L.dirty || appear) measure();
    const row = G.rows[i];
    if (!row) return;
    const t = G.tops[i], b = t + G.hs[i];
    L.idx = i;
    mark(row);
    if (instant || L.reduce || appear) { halt("y0", y0, t); halt("y1", y1, b); }
    else { run(y0, t, springOf(L.spring), "y0"); run(y1, b, springOf(L.spring), "y1"); }
    fade(1, instant);
    draw();
  };
  const hide = (instant = false) => {
    L.idx = -1;
    mark(null);
    press(false);
    if (L.opTo !== 0 || instant) fade(0, instant);
  };
  const press = (on) => {
    if (L.pressed === on) return;
    L.pressed = on;
    const root = rootRef.current;
    if (on) root?.setAttribute("data-pressing", ""); else root?.removeAttribute("data-pressing");
    if (L.reduce) { halt("dip", dip, 0); return; }
    run(dip, on ? 1 : 0, springOf(L.spring, true), "dip");
  };
  // the row the highlight belongs on: the latest of pointer and keyboard focus wins
  const resolve = () => {
    if (!L.hlOn || L.forced) return;
    const want = L.last === "key" ? L.focus ?? L.hover : L.hover ?? L.focus;
    if (want === null || want === undefined) { if (L.idx !== -1 || L.opTo !== 0) hide(); return; }
    if (want !== L.idx || L.opTo !== 1) moveTo(want);
  };

  const rowOf = (node) => {
    const ul = ulRef.current;
    let el = elOf(node);
    while (el && el.parentElement !== ul) el = el.parentElement;
    return el && el.parentElement === ul ? el : null;
  };
  const indexOf = (row) => Array.prototype.indexOf.call(ulRef.current?.children ?? [], row);
  const isLive = (row) => !!row && row.hasAttribute("data-target") && !row.hasAttribute("data-disabled");
  const inTrail = (node, row) => { const t = elOf(node)?.closest?.(".ts-list__trail"); return !!t && !!row && row.contains(t); };

  /* ---------- input */
  const onPointerOver = (e) => {
    if (!L.hlOn || L.forced || e.pointerType === "touch") return;
    const row = rowOf(e.target);
    if (!row) return;
    L.hover = isLive(row) && !inTrail(e.target, row) ? indexOf(row) : null;
    L.last = "pointer";
    resolve();
  };
  const onPointerLeave = (e) => {
    if (e.pointerType === "touch") return;
    L.hover = null;
    resolve();
  };
  const onFocus = (e) => {
    const row = rowOf(e.target);
    const hit = elOf(e.target)?.closest?.(".ts-list__hit");
    let vis = false;
    try { vis = e.target.matches(":focus-visible"); } catch { vis = true; }
    L.focus = row && hit === e.target && isLive(row) && vis ? indexOf(row) : null;
    if (L.focus !== null) L.last = "key";
    resolve();
  };
  const onBlur = (e) => {
    press(false);
    if (rootRef.current?.contains(e.relatedTarget)) return;
    L.focus = null;
    resolve();
  };
  const onKeyDown = (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.repeat && elOf(e.target)?.classList?.contains("ts-list__hit")) {
      const row = rowOf(e.target);
      if (row && indexOf(row) === L.idx) press(true);
    }
  };
  const onKeyUp = () => press(false);

  const onPointerDown = (e) => {
    if (L.forced || L.off) return;
    const row = rowOf(e.target);
    if (!row || !isLive(row) || inTrail(e.target, row)) return;
    const hit = elOf(e.target)?.closest?.(".ts-list__hit");
    if (!hit || !row.contains(hit)) return;
    const i = indexOf(row);
    if (e.pointerType === "touch") {
      // a finger has no hover: the row lights when the press holds still for a moment, so a scroll lights nothing
      clearTimeout(L.touch?.timer); clearTimeout(L.touchHide);
      const T = { id: e.pointerId, x: e.clientX, y: e.clientY, i, shown: false, timer: 0 };
      T.timer = setTimeout(() => { T.shown = true; if (L.hlOn) { L.hover = i; L.last = "pointer"; moveTo(i, true); press(true); } }, 90);
      L.touch = T;
      return;
    }
    if (e.button !== 0) return;
    L.sel = { id: e.pointerId, x: e.clientX, y: e.clientY, hit, on: false, a: null };
    if (L.hlOn) { if (L.idx !== i) { L.hover = i; L.last = "pointer"; resolve(); } press(true); }
  };
  const onPointerMove = (e) => {
    const T = L.touch;
    if (T && e.pointerId === T.id) {
      if (Math.hypot(e.clientX - T.x, e.clientY - T.y) > 8) { clearTimeout(T.timer); L.touch = null; press(false); L.hover = null; resolve(); }
      return;
    }
    const s = L.sel;
    if (!s || e.pointerId !== s.id) return;
    if (!(e.buttons & 1)) { L.sel = null; press(false); return; }
    if (!s.on) {
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) <= 4) return;
      // a drag on a row is a selection, not a press
      s.on = true;
      press(false);
      try { s.hit.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
      s.a = caretAt(s.x, s.y);
    }
    const f = caretAt(e.clientX, e.clientY);
    if (s.a && f) { try { window.getSelection()?.setBaseAndExtent(s.a.node, s.a.offset, f.node, f.offset); } catch { /* a node left the page */ } }
  };
  const onPointerUp = (e) => {
    const T = L.touch;
    if (T && e.pointerId === T.id) {
      clearTimeout(T.timer);
      L.touch = null;
      if (L.hlOn) {
        if (!T.shown) { L.hover = T.i; L.last = "pointer"; moveTo(T.i, true); }
        press(false);
        clearTimeout(L.touchHide);
        L.touchHide = setTimeout(() => { L.hover = null; resolve(); }, 320);
      }
      return;
    }
    const s = L.sel;
    if (s && e.pointerId === s.id) {
      if (s.on) { L.swallow = s.hit; setTimeout(() => { if (L.swallow === s.hit) L.swallow = null; }, 0); }
      L.sel = null;
    }
    press(false);
  };
  const onPointerCancel = (e) => {
    if (L.touch && e.pointerId === L.touch.id) { clearTimeout(L.touch.timer); L.touch = null; L.hover = null; }
    L.sel = null;
    press(false);
    resolve();
  };
  // the click that ends a selecting drag does not press the row
  const onClickCapture = (e) => {
    const hit = elOf(e.target)?.closest?.(".ts-list__hit");
    if (hit && L.swallow === hit) { L.swallow = null; e.preventDefault(); e.stopPropagation(); }
  };

  /* ---------- wiring */
  const fresh = useRef({});
  Object.assign(fresh.current, { draw, measure, moveTo, hide, press });
  useEffect(() => {
    const d = () => fresh.current.draw();
    const u = [y0.on("change", d), y1.on("change", d), op.on("change", d), dip.on("change", d)];
    return () => u.forEach((f) => f());
  }, []);

  // a selection never starts inside a target by itself (it would start a link drag or nothing); the drag above does it
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const h = (e) => { if (elOf(e.target)?.closest?.(".ts-list__hit") && root.contains(elOf(e.target))) e.preventDefault(); };
    root.addEventListener("selectstart", h);
    return () => root.removeEventListener("selectstart", h);
  }, []);

  // one ResizeObserver for the list and its rows: a resting highlight stays exactly on its row
  const roRef = useRef(null);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      L.dirty = true;
      if (L.idx < 0) return;
      fresh.current.measure();
      const t = G.tops[L.idx], b = t + G.hs[L.idx];
      if (t === undefined) { fresh.current.hide(true); return; }
      if (L.anims.y0 || L.anims.y1) { run(y0, t, springOf(L.spring), "y0"); run(y1, b, springOf(L.spring), "y1"); }
      else { y0.set(t); y1.set(b); fresh.current.draw(); }
    });
    roRef.current = { ro, seen: new Set() };
    return () => { ro.disconnect(); roRef.current = null; };
  }, []);
  useEffect(() => {
    const R = roRef.current, ul = ulRef.current;
    if (!R || !ul) return;
    const now = new Set([ul, ...ul.children]);
    for (const el of R.seen) if (!now.has(el)) R.ro.unobserve(el);
    for (const el of now) if (!R.seen.has(el)) R.ro.observe(el);
    R.seen = now;
    L.dirty = true;
  });

  // the gallery's forced states: hover and focus put the highlight on the second row, active dips it there
  useIsoLayoutEffect(() => {
    const ul = ulRef.current;
    if (!ul) return;
    for (const h of ul.querySelectorAll(".ts-list__hit[data-force]")) h.removeAttribute("data-force");
    const forced = forceState === "hover" || forceState === "active" || forceState === "focus";
    const was = L.forced;
    L.forced = forced;
    if (forced) {
      const live = Array.from(ul.children).map((r, i) => (isLive(r) ? i : -1)).filter((i) => i >= 0);
      const i = live[1] ?? live[0];
      if (i === undefined) return;
      if (forceState === "focus") ul.children[i].querySelector(".ts-list__hit")?.setAttribute("data-force", "focus");
      if (!hlOn) return;
      L.dirty = true;
      fresh.current.moveTo(i, true);
      if (forceState === "active") { L.pressed = false; fresh.current.press(true); halt("dip", dip, L.reduce ? 0 : 1); }
      else { L.pressed = true; fresh.current.press(false); halt("dip", dip, 0); }
      fresh.current.draw();
    } else if (was) {
      L.hover = null; L.focus = null;
      fresh.current.hide(true);
      halt("dip", dip, 0);
      fresh.current.draw();
    }
  }, [forceState, hlOn]);

  useEffect(() => () => {
    for (const k of Object.keys(L.anims)) L.anims[k]?.stop();
    L.anims = {};
    clearTimeout(L.touch?.timer); clearTimeout(L.touchHide);
    L.touch = null; L.sel = null;
  }, []);

  // rows: the caller's children, or one ListRow per item (the same markup either way)
  const rows = Array.isArray(items) && items.length
    ? items.map((it, i) => { const { id, ...p } = it ?? {}; return <ListRow key={id ?? i} {...p} />; })
    : children;
  const ListTag = ordered ? "ol" : "ul";
  const Root = as || "div";
  const landmark = Root !== "div" && Root !== "span";

  return (
    <Root
      ref={setRoot}
      className={"ts-list" + (className ? " " + className : "")}
      style={style}
      data-dividers={dividers === "full" || dividers === "none" ? dividers : "inset"}
      data-density={density === "compact" ? "compact" : "comfortable"}
      data-size={size === "sm" || size === "lg" ? size : "md"}
      aria-label={landmark && label ? label : undefined}
      onPointerOver={onPointerOver}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onClickCapture={onClickCapture}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      {...rest}
      data-disabled={flag(off)}
    >
      {hlOn && (
        <span ref={hlRef} className="ts-list__hl" aria-hidden="true">
          <span className="ts-list__fill">
            <i ref={(el) => { pcRef.current[0] = el; }} />
            <i ref={(el) => { pcRef.current[1] = el; }} />
            <i ref={(el) => { pcRef.current[2] = el; }} />
          </span>
        </span>
      )}
      {/* role="list" restores what WebKit drops from a list drawn without markers; it is the element's own role */}
      <ListTag ref={ulRef} className="ts-list__ul" role="list" aria-label={label || undefined} data-ordered={ordered ? "" : undefined}>
        <ListContext.Provider value={{ disabled: off, ordered: !!ordered, linkAs }}>{rows}</ListContext.Provider>
      </ListTag>
    </Root>
  );
});

/**
 * DescriptionList — term and value pairs in a real <dl>: an account's details, an order summary. The term column is
 * as wide as the longest term (up to --ts-description-list-term-share of the width, 40%); values line up and a long value wraps
 * under its own start. Narrower than `stackBelow` (its own width, measured, not the window's) it stacks each term
 * over its value. It has no motion of its own.
 */
export const DescriptionList = forwardRef(function DescriptionList({
  items,
  children,
  align = "start",
  stackBelow = 360,
  dividers = "full",
  density = "comfortable",
  size = "md",
  label = "",
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-list", CSS);
  const dl = useRef(null);
  const setDl = (el) => { dl.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };
  const below = Number(stackBelow) || 0;
  useIsoLayoutEffect(() => {
    const el = dl.current;
    if (!el) return;
    // the width of the list itself (its container's, as a block), unaffected by transforms; fractional from the observer
    const check = (w) => { if (below > 0 && w > 0 && w < below) el.setAttribute("data-stacked", ""); else el.removeAttribute("data-stacked"); };
    check(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((es) => { const e = es[es.length - 1]; check(e.borderBoxSize?.[0]?.inlineSize ?? e.contentRect.width); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [below]);
  const pairs = Array.isArray(items) && items.length
    ? items.map((it, i) => {
      if (!it) return null;
      const k = it.id ?? (typeof it.term === "string" ? it.term : i);
      return [
        <dt key={k + "-t"} {...itemAttrs(it)} data-total={it.total ? "" : undefined}>{it.term}{it.hint !== undefined && it.hint !== null && it.hint !== "" && <span className="ts-dlist__hint">{it.hint}</span>}</dt>,
        <dd key={k + "-v"} data-total={it.total ? "" : undefined}>{it.value}</dd>,
      ];
    })
    : children;
  return (
    <>{sheetTag}<dl
      ref={setDl}
      className={"ts-dlist" + (className ? " " + className : "")}
      style={style}
      data-align={align === "between" ? "between" : "start"}
      data-dividers={dividers === "none" ? "none" : "full"}
      data-density={density === "compact" ? "compact" : "comfortable"}
      data-size={size === "sm" || size === "lg" ? size : "md"}
      aria-label={label || undefined}
      {...rest}
    >{pairs}</dl></>
  );
});

// The sample page is handed to the component by its own file when that file is loaded. Read here, below the
// component, `List` is the exported component; inside its own function the name is the function, which holds no sample.
function sampleOf() { return List.sample; }
