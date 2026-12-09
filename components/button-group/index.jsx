"use client";
import { Children, createElement, cloneElement, forwardRef, isValidElement, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { animate } from "motion/react";
import { flag, registerStyles, useStyles, useIsoLayoutEffect, usePhrases, useReducedMotion, inertAttr, refOf } from "../_shared/theme.jsx";
import { Icon, ICON_NAMES } from "../_shared/icons.jsx";
import { Button } from "../button/index.jsx";
import { DropdownMenu } from "../dropdown-menu/index.jsx";

/**
 * ButtonGroup — a set of actions that belong together, drawn and behaving as one object.
 *
 * It always fits where it is put. When its row is too narrow for every action, the trailing ones (lowest
 * `priority` first, then from the end) fold into one More button that opens the kit's Dropdown Menu with exactly
 * those actions: same label, icon, disabled state and handler, in their order. Which fold is right is decided by
 * measuring once per size change (one ResizeObserver on the group, plus one measure per render), before paint, so
 * a narrow first paint never shows a wrapped or clipped row. When room returns, they come back.
 *
 * Box: a horizontal group asks for its natural width (every action, measured, written to --bgrp-natural) and
 * may shrink below it, so in a flex row it competes for room by that width whatever is folded, and the fold is
 * decided inside the box it was given. A server render has every action in the markup; until the first measure
 * the row wraps onto a hidden second line, so only whole actions show and its height never changes.
 *
 * Folding moves by transform only: an action that leaves closes into the More button and one that returns opens
 * out of it on the named `spring`, the neighbours sliding from their old places (measured, then played from where
 * they were). A new size mid-flight stops what is running and starts from where things are, so a dragged resize
 * never queues animations. will-change is set only while something moves. Reduced motion: it folds in place.
 *
 * Attached (default): one outline. Outer corners follow the theme's button shape (pill under buttonShape="pill"),
 * inner corners are square, and there is exactly one hairline between neighbours, whatever their variants: each
 * slot draws its own top, bottom and leading edge, and only the last draws its trailing edge, so a seam can be
 * neither doubled nor missing. Between two filled buttons (primary, danger) the seam is the page showing through
 * (--ts-button-group-seam-fill); between any other pair it is a hairline of ink (--ts-button-group-seam-line). The child
 * Buttons' own rings and shadows give way to it. The seam beside a hovered or pressed button steps back (a colour change).
 * The focused button's slot rises above both neighbours, so its ring draws whole.
 *
 * Children: Buttons get the group's `size`, `variant` and `disabled` unless they set their own; their ref,
 * handlers and aria-* are untouched. Also supported: a DropdownMenu (its trigger becomes a Button of the group, and
 * folded it becomes a submenu of More), and a wrapper around one Button (a Tooltip): the inner Button takes the
 * defaults. Anything else takes its slot, seam and outline as it is and, folded, is clicked by its menu item.
 * `priority` and `menuLabel` on a child are read here and never reach the DOM.
 */

// the kit's named springs (tokens.json -> motion.springs): the one place this file takes them
const SPRINGS = { snappy: [420, 34], settle: [220, 24], soft: [120, 18], entrance: [90, 16], playful: [90, 9] };
const moveWith = (name) => {
  const [stiffness, damping] = SPRINGS[name] ?? SPRINGS.snappy;
  return { type: "spring", stiffness, damping, opacity: { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] } };
};
// Every word the group says, in English. An app changes one with `labels`, or all of them with a Phrasebook on <Theme>.
// `options` and `action` are the menu names of a Dropdown Menu or a Button that gives none of its own.
const WORDS = { more: "More", count: { one: "{n} more action", other: "{n} more actions" }, options: "Options", action: "Continue" };
const FILLED = new Set(["primary", "danger"]);
const FOCUSABLE = 'button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
const PRESSABLE = "button,a[href],[role=button]";
const MORE = "\u0000more";
const DEV = typeof process === "undefined" || process.env?.NODE_ENV !== "production";

const S = ".ts-bgrp.is-attached .ts-bgrp__slot[data-v]";
// the seam on each side of a lit slot: its own leading edge, and the leading edge of the next shown slot
const stepBack = (lit) => `${S}:not(.is-first)${lit},${S}${lit}~[data-v]:not(${S}${lit}~[data-v]~[data-v])`;
const LIVE = ":not(:has(:disabled,[aria-disabled=true]))";

const CSS = `
.ts-bgrp{--bgrp-radius:var(--ts-button-group-radius,var(--ts-radius-button,var(--ts-radius-md)));--bgrp-line:var(--ts-button-group-line,var(--ts-line));
  --bgrp-seam-line:var(--ts-button-group-seam-line,color-mix(in srgb,var(--ts-ink) 16%,transparent));--bgrp-seam-fill:var(--ts-button-group-seam-fill,color-mix(in srgb,var(--ts-bg) 58%,transparent));--bgrp-hairline:1px;--bgrp-gap:var(--ts-button-group-gap,8px);
  --bgrp-more-pad:calc(12px * var(--ts-size,1));--bgrp-h:calc(42px * var(--ts-size,1));--bgrp-row:var(--bgrp-h);
  position:relative;box-sizing:border-box;display:flex;flex-wrap:nowrap;align-items:stretch;min-width:0;max-width:100%;
  width:var(--bgrp-natural,auto);vertical-align:middle;font-family:var(--ts-font)}
.ts-bgrp--sm{--bgrp-h:calc(34px * var(--ts-size,1))}
.ts-bgrp--lg{--bgrp-h:calc(52px * var(--ts-size,1))}
.ts-bgrp.is-detached{gap:var(--bgrp-gap)}
.ts-bgrp.is-full{width:100%}
.ts-bgrp.is-still{width:auto;flex-shrink:0}
.ts-bgrp.is-vertical{display:inline-flex;flex-direction:column;width:auto;flex-shrink:0}
.ts-bgrp.is-unmeasured.is-fold{flex-wrap:wrap;overflow:hidden;max-height:var(--bgrp-row)}
.ts-bgrp__slot{position:relative;display:flex;flex:none;min-width:0;--bgrp-s:var(--bgrp-seam-line)}
.ts-bgrp.is-full .ts-bgrp__slot:not(.is-folded):not(.is-idle){flex:1 1 0}
.ts-bgrp.is-full .ts-bgrp__slot>*,.ts-bgrp.is-vertical .ts-bgrp__slot>*{flex:1 1 auto}
.ts-bgrp.is-full.is-measuring .ts-bgrp__slot{flex:none}
.ts-bgrp__slot:focus-within,.ts-bgrp__slot[data-focus]{z-index:3}
.ts-bgrp__slot.is-folded,.ts-bgrp__slot.is-idle{position:absolute;top:0;inset-inline-start:0;width:max-content;visibility:hidden;pointer-events:none}
.ts-bgrp__slot[data-seam=fill]{--bgrp-s:var(--bgrp-seam-fill)}
.ts-bgrp__slot.is-first{--bgrp-s:var(--bgrp-line)}
.ts-bgrp__edge{display:none}
.ts-bgrp.is-attached .ts-bgrp__edge{display:block;position:absolute;inset:0;z-index:1;box-sizing:border-box;pointer-events:none;
  border:var(--bgrp-hairline) solid var(--bgrp-line);border-inline-end-width:0;border-inline-start-color:var(--bgrp-s);
  transition:border-color .18s cubic-bezier(.2,.8,.2,1)}
.ts-bgrp.is-attached .ts-bgrp__slot.is-last>.ts-bgrp__edge{border-inline-end-width:var(--bgrp-hairline)}
.ts-bgrp.is-attached.is-vertical .ts-bgrp__edge{border-inline-start-color:var(--bgrp-line);border-inline-end-width:var(--bgrp-hairline);border-block-end-width:0;border-block-start-color:var(--bgrp-s)}
.ts-bgrp.is-attached.is-vertical .ts-bgrp__slot.is-last>.ts-bgrp__edge{border-block-end-width:var(--bgrp-hairline)}
.ts-bgrp.is-attached .ts-bgrp__slot .ts-btn{box-shadow:none}
.ts-bgrp.is-attached .ts-bgrp__slot .ts-btn:not(.is-busy),.ts-bgrp.is-attached .ts-bgrp__edge{
  border-start-start-radius:var(--bgrp-ss);border-start-end-radius:var(--bgrp-se);border-end-start-radius:var(--bgrp-es);border-end-end-radius:var(--bgrp-ee)}
.ts-bgrp.is-attached .ts-bgrp__slot .ts-btn:not(.is-busy){transition-property:background-color,color,box-shadow,opacity}
.ts-bgrp.is-attached .ts-bgrp__slot{--bgrp-ss:0px;--bgrp-se:0px;--bgrp-es:0px;--bgrp-ee:0px}
.ts-bgrp.is-attached:not(.is-vertical) .ts-bgrp__slot.is-first{--bgrp-ss:var(--bgrp-radius);--bgrp-es:var(--bgrp-radius)}
.ts-bgrp.is-attached:not(.is-vertical) .ts-bgrp__slot.is-last{--bgrp-se:var(--bgrp-radius);--bgrp-ee:var(--bgrp-radius)}
.ts-bgrp.is-attached.is-vertical .ts-bgrp__slot.is-first{--bgrp-ss:var(--bgrp-radius);--bgrp-se:var(--bgrp-radius)}
.ts-bgrp.is-attached.is-vertical .ts-bgrp__slot.is-last{--bgrp-es:var(--bgrp-radius);--bgrp-ee:var(--bgrp-radius)}
.ts-bgrp.is-attached .ts-bgrp__slot:is(.is-folded,.is-idle){--bgrp-ss:var(--bgrp-radius);--bgrp-se:var(--bgrp-radius);--bgrp-es:var(--bgrp-radius);--bgrp-ee:var(--bgrp-radius)}
.ts-bgrp.is-attached .ts-bgrp__slot:is(.is-folded,.is-idle)>.ts-bgrp__edge{border-width:var(--bgrp-hairline);border-color:var(--bgrp-line)}
@media (hover:hover){${stepBack(":hover" + LIVE)}{--bgrp-s:transparent}}
${stepBack(":active" + LIVE)},${stepBack("[data-hover]")}{--bgrp-s:transparent}
.ts-bgrp__count{font-variant-numeric:tabular-nums;font-size:.86em;opacity:.72;min-width:1ch;text-align:center}
@media (max-width:640px),(pointer:coarse){.ts-bgrp{--bgrp-row:max(44px,var(--bgrp-h))}}
@media (prefers-reduced-motion:reduce){.ts-bgrp.is-attached .ts-bgrp__edge{transition:none}}
@media (forced-colors:active){
  .ts-bgrp.is-attached .ts-bgrp__edge{border-color:CanvasText;--bgrp-s:CanvasText}
  .ts-bgrp.is-attached .ts-bgrp__slot{--bgrp-s:CanvasText}
}
@media print{
  .ts-bgrp{width:auto;flex-wrap:wrap;gap:4px;max-height:none;overflow:visible}
  .ts-bgrp__slot.is-folded{position:relative;visibility:visible;width:auto}
  .ts-bgrp__more{display:none}
  .ts-bgrp.is-attached .ts-bgrp__edge{border-width:var(--bgrp-hairline);border-color:var(--bgrp-line)}
  .ts-bgrp.is-attached .ts-bgrp__slot{--bgrp-ss:var(--bgrp-radius);--bgrp-se:var(--bgrp-radius);--bgrp-es:var(--bgrp-radius);--bgrp-ee:var(--bgrp-radius)}
}
`;
registerStyles("ts-button-group", CSS);

const textOf = (node) => (node == null || typeof node === "boolean" ? "" : typeof node === "string" || typeof node === "number" ? String(node)
  : Array.isArray(node) ? node.map(textOf).join("") : isValidElement(node) && !node.props["aria-hidden"] ? textOf(node.props.children) : "");
const iconName = (icon) => (typeof icon === "string" && ICON_NAMES.includes(icon) ? icon
  : isValidElement(icon) && typeof icon.props?.name === "string" && ICON_NAMES.includes(icon.props.name) ? icon.props.name : undefined);
const variantOf = (cls = "") => (/\bts-btn--primary\b/.test(cls) ? "primary" : /\bts-btn--danger\b/.test(cls) ? "danger" : undefined);

// which actions fold: none if every one fits; else the lowest priority first (ties: from the end) until the rest
// and the More button fit. `least` forces at least that many into the menu (the gallery's "active" state).
function planFold(widths, prios, more, room, gap, least) {
  const n = widths.length, sum = (a) => a.reduce((x, y) => x + y, 0);
  const folded = new Set();
  if (!least && sum(widths) + gap * Math.max(0, n - 1) <= room + 0.01) return folded;
  const order = widths.map((_, i) => i).sort((a, b) => prios[a] - prios[b] || b - a);
  for (const i of order) {
    folded.add(i);
    const shown = widths.filter((_, j) => !folded.has(j));
    if (folded.size >= least && sum(shown) + more + gap * shown.length <= room + 0.01) break;
  }
  return folded;
}
const sameKeys = (a, b) => a.length === b.length && a.every((k, i) => k === b[i]);

/** The More button, as DropdownMenu's trigger. `open` is the menu's own, not the button's. */
function moreTrigger({ open, ...t }, { variant, size, count, name }) {
  return (
    <Button {...t} variant={variant} size={size} className="ts-bgrp__morebtn" style={{ paddingInline: "var(--bgrp-more-pad)" }}
      aria-label={name} icon={<Icon name="more" size={18} stroke={2.4} />}>
      <span className="ts-bgrp__count" aria-hidden>{count}</span>
    </Button>
  );
}

export const ButtonGroup = forwardRef(function ButtonGroup({
  children,
  attached = true,
  orientation = "horizontal",
  size = "md",
  variant = "secondary",
  fullWidth = false,
  overflow = "fold",
  spring = "snappy",
  label,
  labels,
  disabled = false,
  onFoldChange,
  demo = false,
  as: Tag = "div",
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-button-group", CSS);
  const reduce = useReducedMotion();
  const say = usePhrases("button-group", WORDS, labels);
  const vertical = orientation === "vertical";
  const folds = overflow === "fold" && !vertical;
  const isDisabled = disabled || forceState === "disabled";
  const least = forceState === "active" ? 2 : 0;

  const root = useRef(null);
  const setRoot = useCallback((el) => { root.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; }, [ref]);
  const slots = useRef(new Map());
  const slotRefs = useRef(new Map());
  const slotRef = (k) => {
    let f = slotRefs.current.get(k);
    if (!f) { f = (el) => { if (el) slots.current.set(k, el); else slots.current.delete(k); }; slotRefs.current.set(k, f); }
    return f;
  };
  const moreBtn = useRef(null);

  const [fold, setFold] = useState({ keys: [], measured: false });
  const foldNow = useRef(fold);
  foldNow.current = fold;

  // ── the actions ──
  const raw = Children.toArray(children).filter(isValidElement);
  const keys = raw.map((c) => c.key);
  const foldedKeys = folds ? fold.keys.filter((k) => keys.includes(k)) : [];
  const folded = new Set(foldedKeys);
  const shownKeys = keys.filter((k) => !folded.has(k));
  const count = foldedKeys.length;
  const forcedKey = forceState === "hover" || forceState === "focus" ? shownKeys[Math.floor((shownKeys.length - 1) / 2)] : undefined;

  const withDefaults = (p, k) => {
    const out = { ...p };
    if (out.size === undefined) out.size = size;
    if (out.variant === undefined) out.variant = variant;
    if (out.disabled === undefined && isDisabled) out.disabled = true;
    if (k !== undefined && k === forcedKey && out.forceState === undefined) out.forceState = forceState;
    return out;
  };
  const asButton = (el, k, key) => {
    const { priority, menuLabel, ...p } = el.props;
    return createElement(Button, { ...withDefaults(p, k), key, ref: refOf(el) });
  };

  const items = raw.map((child) => {
    const k = child.key;
    const { priority = 0, menuLabel, ...p } = child.props;
    const prio = Number(priority) || 0;
    if (child.type === Button) {
      const q = withDefaults(p, k);
      return { key: k, prio, variant: q.variant, node: createElement(Button, { ...q, key: k, ref: refOf(child) }),
        menu: { label: menuLabel ?? (textOf(p.children) || (typeof p.label === "string" && p.children == null ? p.label : "") || p["aria-label"] || say("action")),
          icon: iconName(p.icon), disabled: !!q.disabled, danger: q.variant === "danger" || q.variant === "danger-quiet" } };
    }
    if (child.type === DropdownMenu) {
      const tDis = p.disabled ?? (isDisabled || undefined);
      let trigger = p.trigger;
      let tVariant = variant;
      if (isValidElement(trigger) && trigger.type === Button) { tVariant = trigger.props.variant ?? variant; trigger = asButton(trigger, undefined); }
      else if (typeof trigger === "function") { const f = trigger; trigger = (tp) => { const el = f(tp); return isValidElement(el) && el.type === Button ? cloneElement(el, withDefaults(el.props)) : el; }; }
      else if (!trigger) {
        const text = p.label ?? say("options"), ic = p.icon && p.icon !== "none" && p.icon !== "more" ? p.icon : null;
        trigger = ({ open, ...tp }) => (
          <Button {...tp} {...withDefaults({}, k)} disabled={tp.disabled} icon={ic ? <Icon name={ic} size={16} /> : undefined}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{text}<Icon name="chevronDown" size={14} stroke={2.2} /></span>
          </Button>
        );
      }
      const wrap = (list) => (list ?? []).map((it) => (!it || it.separator || it.type === "separator" || it.type === "label" || it.type === "group" ? it
        : it.items ? { ...it, items: wrap(it.items) }
        : { ...it, onSelect: () => { it.onSelect?.(); p.onSelect?.(it.id ?? it.label, it); } }));
      return { key: k, prio, variant: tVariant, node: createElement(DropdownMenu, { ...p, key: k, ref: refOf(child), trigger, disabled: tDis }),
        menu: { kind: "menu", label: menuLabel ?? (typeof p.label === "string" ? p.label : say("options")), icon: iconName(p.icon === "more" ? undefined : p.icon),
          disabled: !!tDis || !(p.items ?? []).length, items: wrap(p.items) } };
    }
    const inner = isValidElement(p.children) && p.children.type === Button ? p.children : null;
    if (inner) {
      const ip = inner.props;
      const q = withDefaults(ip, k);
      return { key: k, prio: prio || Number(ip.priority) || 0, variant: q.variant,
        node: createElement(child.type, { ...p, key: k, ref: refOf(child) }, asButton(inner, k)),
        menu: { label: menuLabel ?? ip.menuLabel ?? (textOf(ip.children) || (typeof ip.label === "string" && ip.children == null ? ip.label : "") || ip["aria-label"] || (typeof p.label === "string" ? p.label : "")),
          icon: iconName(ip.icon), disabled: !!q.disabled, danger: q.variant === "danger" } };
    }
    return { key: k, prio, variant: variantOf(p.className),
      node: createElement(child.type, typeof child.type === "string" ? { ...p, key: k, ref: refOf(child) } : { ...p, key: k, ref: refOf(child) }),
      menu: { label: menuLabel ?? (textOf(p.children) || p["aria-label"] || p.title || ""), icon: iconName(p.icon), disabled: !!(p.disabled || p["aria-disabled"]) } };
  });

  // ── measure and decide, before paint ──
  const snap = useRef(null);
  const handed = useRef(null);
  const flying = useRef(new Set());
  const anims = useRef(new Map());
  const naturalPx = useRef("");

  const read = () => {
    const el = root.current;
    if (!el || !folds) return null;
    const full = fullWidth;
    if (full) el.classList.add("is-measuring");
    const widths = keys.map((k) => { const s = slots.current.get(k); return s ? parseFloat(getComputedStyle(s).width) || 0 : 0; });
    const moreEl = slots.current.get(MORE);
    const more = moreEl ? parseFloat(getComputedStyle(moreEl).width) || 0 : 0;
    if (full) el.classList.remove("is-measuring");
    const cs = getComputedStyle(el);
    const gap = parseFloat(cs.columnGap) || 0;
    if (!widths.length || widths.some((w) => !(w > 0)) || !(more > 0)) return null;   // hidden (display: none above it): wait to be shown
    const natural = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    const px = full ? "" : Math.ceil(natural) + "px";
    if (px !== naturalPx.current) { naturalPx.current = px; if (px) el.style.setProperty("--bgrp-natural", px); else el.style.removeProperty("--bgrp-natural"); }
    const room = parseFloat(getComputedStyle(el).width) || 0;
    if (!(room > 0)) return null;
    const f = planFold(widths, keys.map((_, i) => items[i].prio), more, room, gap, Math.min(least, Math.max(0, keys.length - 1)));
    return keys.filter((_, i) => f.has(i));
  };

  const takeSnapshot = (next) => {
    const el = root.current;
    const rr = el.getBoundingClientRect();
    const pos = new Map();
    for (const [k, s] of slots.current) { const r = s.getBoundingClientRect(); pos.set(k, r.left + r.width / 2 - rr.left); }
    snap.current = { pos, was: new Set(foldNow.current.keys), wasCount: foldNow.current.keys.filter((k) => keys.includes(k)).length, flying: new Set(flying.current), measured: foldNow.current.measured };
    const a = typeof document !== "undefined" ? document.activeElement : null;
    if (a && moreBtn.current !== a) handed.current = null;
    for (const k of next) if (slots.current.get(k)?.contains(a)) handed.current = k;
  };

  const sync = (urgent) => {
    const next = read();
    if (!next) return;
    const now = foldNow.current;
    if (now.measured && sameKeys(next, now.keys)) { if (urgent) contain(); return; }
    takeSnapshot(next);
    const value = { keys: next, measured: true };
    foldNow.current = value;
    if (urgent) flushSync(() => setFold(value)); else setFold(value);
  };
  const syncNow = useRef(sync);
  syncNow.current = sync;

  // ── play the change: everything by transform, from where it was ──
  const fly = (el, key, kf, leave, transition) => {
    const prev = anims.current.get(el);
    prev?.controls.stop();
    const token = {};
    if (leave) { el.style.visibility = "visible"; flying.current.add(key); } else flying.current.delete(key);
    el.style.willChange = "transform, opacity";
    const controls = animate(el, kf, transition);
    anims.current.set(el, { controls, token, key, leave, transition });
    controls.then(() => {
      if (anims.current.get(el)?.token !== token) return;
      anims.current.delete(el);
      el.style.willChange = "";
      if (leave) { el.style.visibility = ""; flying.current.delete(key); animate(el, { x: 0, scale: 1, opacity: 1 }, { duration: 0 }); }
    });
  };
  // The box narrowed while a slot was still sliding home (no new fold, so nothing was replayed): if that slot now
  // reaches past an edge, carry it on from just inside. Reads only while something moves; a no-op at rest.
  const contain = () => {
    if (!anims.current.size || !root.current) return;
    const rr = root.current.getBoundingClientRect(), box = root.current.clientWidth;
    const redo = [];
    for (const [el, a] of anims.current) {
      if (a.leave) continue;
      const r = el.getBoundingClientRect();
      if (r.right - rr.left <= box + 0.5 && r.left - rr.left >= -0.5) continue;
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform);
      const half = r.width / 2, c = r.left + half - rr.left, home = c - m.m41;
      const to = Math.min(Math.max(c, half), Math.max(half, box - half));
      redo.push([el, a, to - home, m.a || 1, parseFloat(getComputedStyle(el).opacity)]);
    }
    for (const [el, a, x, sc, op] of redo) fly(el, a.key, { x: [x, 0], scale: [sc, 1], opacity: [op, 1] }, false, a.transition);
  };
  const stopAll = () => {
    for (const [el, a] of anims.current) { a.controls.stop(); el.style.willChange = ""; el.style.visibility = ""; animate(el, { x: 0, scale: 1, opacity: 1 }, { duration: 0 }); }
    anims.current.clear();
    flying.current.clear();
  };

  useIsoLayoutEffect(() => {
    const s = snap.current;
    snap.current = null;
    if (!s) return;
    // focus: an action that folds while it has focus hands it to More, and takes it back when it returns
    const a = document.activeElement;
    if (handed.current) {
      const back = slots.current.get(handed.current);
      if (folded.has(handed.current)) { if (!moreBtn.current?.contains(a) && (!a || a === document.body || slots.current.get(handed.current)?.contains(a))) moreBtn.current?.focus({ preventScroll: true }); }
      else if (back && moreBtn.current === a) { back.querySelector(FOCUSABLE)?.focus({ preventScroll: true }); handed.current = null; }
    }
    if (!s.measured || reduce) { stopAll(); return; }
    const el = root.current;
    const rr = el.getBoundingClientRect();
    const t = moveWith(spring);
    const all = [...keys, MORE];
    // reads first, then writes
    const info = new Map();
    for (const k of all) {
      const node = slots.current.get(k);
      if (!node) continue;
      const r = node.getBoundingClientRect();
      const m = new DOMMatrixReadOnly(getComputedStyle(node).transform === "none" ? undefined : getComputedStyle(node).transform);
      info.set(k, { node, at: r.left + r.width / 2 - rr.left - m.m41, half: node.offsetWidth / 2, scale: m.a || 1, op: parseFloat(getComputedStyle(node).opacity) });
    }
    const moreAt = info.get(MORE)?.at ?? 0;
    // a place replayed from the old, wider box may lie past the new edge: keep every box inside the group's
    const box = el.clientWidth;
    const inside = (c, half) => Math.min(Math.max(c, half), Math.max(half, box - half));
    for (const k of all) {
      const it = info.get(k);
      if (!it) continue;
      const wasShown = k === MORE ? s.wasCount > 0 : !s.was.has(k) && s.pos.has(k);
      const isShown = k === MORE ? count > 0 : !folded.has(k);
      const old = inside(s.pos.get(k) ?? it.at, it.half * it.scale);
      const midLeave = s.flying.has(k);
      if (wasShown && isShown) {
        const dx = old - it.at;
        if (Math.abs(dx) > 0.5 || it.scale !== 1 || it.op !== 1) fly(it.node, k, { x: [dx, 0], scale: [it.scale, 1], opacity: [it.op, 1] }, false, t);
      } else if (wasShown && !isShown) {
        const to = k === MORE ? old - it.at : moreAt - it.at;
        fly(it.node, k, { x: [old - it.at, to], scale: [it.scale, k === MORE ? 0.6 : 0.4], opacity: [it.op, 0] }, true, t);
      } else if (!wasShown && isShown) {
        if (k === MORE) fly(it.node, k, { x: [0, 0], scale: [midLeave ? it.scale : 0.6, 1], opacity: [midLeave ? it.op : 0, 1] }, false, t);
        else {
          const from = midLeave ? old : s.wasCount > 0 ? s.pos.get(MORE) ?? it.at : it.at;
          fly(it.node, k, { x: [from - it.at, 0], scale: [midLeave ? it.scale : 0.4, 1], opacity: [midLeave ? it.op : 0, 1] }, false, t);
        }
      } else if (midLeave) {
        // still on its way into the menu, but the menu moved: aim at where it is now
        fly(it.node, k, { x: [old - it.at, k === MORE ? old - it.at : moreAt - it.at], scale: [it.scale, k === MORE ? 0.6 : 0.4], opacity: [it.op, 0] }, true, t);
      }
    }
  }, [fold]);

  // measure on every render (children, labels, size can all change the widths); a no-op when nothing changed
  useIsoLayoutEffect(() => { syncNow.current(false); });

  // one observer for size changes; fonts arriving late change the widths once
  useEffect(() => {
    const el = root.current;
    if (!el || !folds || typeof ResizeObserver === "undefined") return;
    let alive = true;
    const ro = new ResizeObserver(() => { if (alive) syncNow.current(true); });
    ro.observe(el);
    document.fonts?.ready?.then(() => { if (alive) syncNow.current(true); });
    return () => { alive = false; ro.disconnect(); };
  }, [folds]);
  useEffect(() => () => stopAll(), []);
  useEffect(() => { if (reduce) stopAll(); }, [reduce]);

  const told = useRef(0);
  useEffect(() => {
    if (!fold.measured || count === told.current) return;
    told.current = count;
    onFoldChange?.(count);
  }, [count, fold.measured]);

  useEffect(() => {
    if (DEV && !demo && !label && !rest["aria-label"] && !rest["aria-labelledby"]) console.warn("ButtonGroup: no `label` or aria-labelledby, so the group has no name. An icon-only set needs one.");
  }, []);

  if (demo && !raw.length) return <>{sheetTag}<ScheduleDemo spring={spring} attached={attached} size={size} forceState={forceState} /></>;

  // ends follow what is shown. A seam is drawn by the button after it, over its own first pixel column: over a filled
  // button it is the page showing through (--ts-button-group-seam-fill), over any other a hairline of ink (--ts-button-group-seam-line).
  // Either way it differs from both sides, so every pair has one line.
  const firstKey = shownKeys[0] ?? (count ? MORE : undefined);
  const lastKey = count ? MORE : shownKeys[shownKeys.length - 1];
  const seam = (k, v) => (FILLED.has(v) ? "fill" : undefined);

  const clickSlot = (k) => slots.current.get(k)?.querySelector(PRESSABLE)?.click();
  const menuItems = items.filter((it) => folded.has(it.key)).map((it) => (it.menu.kind === "menu"
    ? { id: it.key, label: it.menu.label, icon: it.menu.icon, disabled: it.menu.disabled, items: it.menu.items }
    : { id: it.key, label: it.menu.label, icon: it.menu.icon, disabled: it.menu.disabled, danger: it.menu.danger, onSelect: () => clickSlot(it.key) }));
  const countName = say("count", { n: count, count }, count);

  const cls = "ts-bgrp ts-bgrp--" + (size === "sm" || size === "lg" ? size : "md")
    + (attached ? " is-attached" : " is-detached") + (vertical ? " is-vertical" : "") + (fullWidth && !vertical ? " is-full" : "")
    + (folds ? " is-fold" : " is-still") + (folds && !fold.measured ? " is-unmeasured" : "") + (className ? " " + className : "");

  return (
    <>{sheetTag}
      <Tag ref={setRoot} role="group" aria-label={label} className={cls} style={style} data-orientation={orientation} {...rest} data-disabled={flag(isDisabled)}>
        {items.map((it) => {
          const k = it.key, off = folded.has(k);
          return (
            <span key={k} ref={slotRef(k)} {...inertAttr(off)} data-v={off ? undefined : ""}
              className={"ts-bgrp__slot" + (off ? " is-folded" : "") + (k === firstKey ? " is-first" : "") + (k === lastKey ? " is-last" : "")}
              data-seam={off ? undefined : seam(k, it.variant)}
              data-hover={forceState === "hover" && k === forcedKey ? "" : undefined} data-focus={forceState === "focus" && k === forcedKey ? "" : undefined}>
              {it.node}
              <span className="ts-bgrp__edge" aria-hidden />
            </span>
          );
        })}
        {folds && (
          <span ref={slotRef(MORE)} {...inertAttr(!count)} data-v={count ? "" : undefined} data-seam={count ? seam(MORE, variant) : undefined}
            className={"ts-bgrp__slot ts-bgrp__more" + (count ? "" : " is-idle") + (MORE === firstKey ? " is-first" : "") + (MORE === lastKey ? " is-last" : "")}>
            <DropdownMenu ref={moreBtn} label={say("more")} items={menuItems} placement="bottom-end" disabled={isDisabled}
              forceState={forceState === "active" && count ? "open" : undefined}
              trigger={(tp) => moreTrigger(tp, { variant, size, count, name: countName })} />
            <span className="ts-bgrp__edge" aria-hidden />
          </span>
        )}
      </Tag>
    </>
  );
});

// ── the gallery's demo: a Northwind rota whose toolbar folds as its panel narrows ──────────────────────────────
const DEMO_CSS = `
.ts-bgrp-demo{width:min(1000px,100%);color:var(--ts-ink);font-family:var(--ts-font);text-align:left;container:ts-bgrp-demo / inline-size}
.ts-bgrp-demo__panel{position:relative;box-sizing:border-box;width:100%;max-width:100%;min-width:0;padding:20px 22px 16px;border-radius:var(--ts-radius-lg);
  background:var(--ts-surface);box-shadow:0 0 0 1px var(--ts-line),var(--ts-shadow)}
.ts-bgrp-demo__head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:14px;min-width:0}
.ts-bgrp-demo__eyebrow{font:600 11px/1 var(--ts-font-mono);letter-spacing:.14em;text-transform:uppercase;color:var(--ts-ink2)}
.ts-bgrp-demo__title{margin:6px 0 0;font-size:22px;font-weight:650;letter-spacing:-.02em}
.ts-bgrp-demo__week{font-size:13px;color:var(--ts-ink2);font-variant-numeric:tabular-nums;white-space:nowrap}
.ts-bgrp-demo__bar{display:flex;align-items:center;gap:12px;min-width:0}
.ts-bgrp-demo__bar>.ts-bgrp.is-fold{flex:0 1 auto}
.ts-bgrp-demo__gap{flex:1 1 0;min-width:0}
.ts-bgrp-demo__barweek{font-size:13px;font-weight:550;color:var(--ts-ink2);white-space:nowrap;font-variant-numeric:tabular-nums}
.ts-bgrp-demo__list{list-style:none;margin:16px 0 0;padding:0;display:grid;gap:2px}
.ts-bgrp-demo__row{all:unset;box-sizing:border-box;width:100%;display:grid;grid-template-columns:110px minmax(0,1fr) auto;align-items:center;gap:14px;
  min-height:48px;padding:8px 12px;border-radius:var(--ts-radius-md);cursor:pointer;font-size:14px;transition:background-color .18s}
.ts-bgrp-demo__row:hover{background:var(--ts-surface2)}
.ts-bgrp-demo__row[aria-pressed=true]{background:color-mix(in srgb,var(--ts-accent) 14%,var(--ts-surface))}
.ts-bgrp-demo__row:focus-visible{outline:2px solid var(--ts-focus);outline-offset:-2px}
.ts-bgrp-demo__time{font-variant-numeric:tabular-nums;color:var(--ts-ink2);font-size:13px}
.ts-bgrp-demo__who{display:grid;min-width:0}
.ts-bgrp-demo__who b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-bgrp-demo__who span{font-size:13px;color:var(--ts-ink2)}
.ts-bgrp-demo__tags{display:flex;gap:6px}
.ts-bgrp-demo__tag{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;font-size:12px;font-weight:550;
  background:var(--ts-surface2);color:var(--ts-ink2);box-shadow:inset 0 0 0 1px var(--ts-line)}
.ts-bgrp-demo__tag.is-open{color:var(--ts-warning)}
.ts-bgrp-demo__foot{display:flex;justify-content:space-between;gap:12px;margin-top:12px;padding-top:12px;border-top:1px solid var(--ts-line);font-size:13px;color:var(--ts-ink2);font-variant-numeric:tabular-nums}
.ts-bgrp-demo__handle{position:absolute;top:50%;inset-inline-end:-9px;width:18px;height:64px;margin-top:-32px;display:grid;place-items:center;cursor:ew-resize;touch-action:none;
  border-radius:999px;background:var(--ts-surface);box-shadow:0 0 0 1px var(--ts-line),var(--ts-shadow);outline:none;-webkit-tap-highlight-color:transparent;z-index:2}
/* the hit area reaches further into the panel than out of it: on a phone the handle sits 5px from the screen's edge */
.ts-bgrp-demo__handle::before{content:"";position:absolute;inset-block:-10px;inset-inline:-22px -5px}
.ts-bgrp-demo__handle i{display:block;width:2px;height:22px;border-radius:2px;background:color-mix(in srgb,var(--ts-ink) 34%,transparent);box-shadow:4px 0 0 color-mix(in srgb,var(--ts-ink) 34%,transparent);transform:translateX(-2px)}
.ts-bgrp-demo__handle:hover i,.ts-bgrp-demo__handle[data-held] i{background:var(--ts-ink);box-shadow:4px 0 0 var(--ts-ink)}
.ts-bgrp-demo__handle:focus-visible{box-shadow:0 0 0 1px var(--ts-line),0 0 0 3px var(--ts-surface),0 0 0 5px var(--ts-focus)}
@container ts-bgrp-demo (max-width:560px){
  .ts-bgrp-demo__panel{padding:16px 14px 12px}
  .ts-bgrp-demo__barweek{display:none}
  .ts-bgrp-demo__bar{gap:8px}
  .ts-bgrp-demo__row{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"who tags" "time tags";row-gap:2px}
  .ts-bgrp-demo__who{grid-area:who}.ts-bgrp-demo__time{grid-area:time}.ts-bgrp-demo__tags{grid-area:tags}
}
@container ts-bgrp-demo (min-width:561px){.ts-bgrp-demo__week{display:none}}
`;
registerStyles("ts-button-group-demo", DEMO_CSS);

const WEEKS = [
  { name: "30 Nov – 6 Dec", shifts: [
    { id: "a1", time: "Mon 07:00–15:00", who: "Amara Okafor", role: "Dispatch" },
    { id: "a2", time: "Mon 15:00–23:00", who: "Lena Fischer", role: "Warehouse" },
    { id: "a3", time: "Tue 07:00–15:00", who: "Tomás Ruiz", role: "Front desk" },
    { id: "a4", time: "Wed 09:00–17:00", who: "Priya Nair", role: "Support" },
  ] },
  { name: "7 – 13 Dec", shifts: [
    { id: "b1", time: "Mon 07:00–15:00", who: "Priya Nair", role: "Support" },
    { id: "b2", time: "Mon 15:00–23:00", who: "Jonah Bell", role: "Warehouse" },
    { id: "b3", time: "Tue 07:00–15:00", who: "Amara Okafor", role: "Dispatch" },
    { id: "b4", time: "Thu 09:00–17:00", who: "Lena Fischer", role: "Front desk" },
    { id: "b5", time: "Fri 15:00–23:00", who: "Tomás Ruiz", role: "Warehouse" },
  ] },
  { name: "14 – 20 Dec", shifts: [
    { id: "c1", time: "Mon 07:00–15:00", who: "Jonah Bell", role: "Dispatch" },
    { id: "c2", time: "Wed 15:00–23:00", who: "Priya Nair", role: "Support" },
    { id: "c3", time: "Sat 08:00–14:00", who: "Lena Fischer", role: "Warehouse" },
  ] },
];
const MIN_W = 300;

function ScheduleDemo({ spring, attached, size, forceState }) {
  const sheetTag = useStyles("ts-button-group-demo", DEMO_CSS);
  const [week, setWeek] = useState(1);
  const [lists, setLists] = useState(() => WEEKS.map((w) => w.shifts));
  const [picked, setPicked] = useState("b3");
  const [marks, setMarks] = useState({});
  const [said, setSaid] = useState("");
  const [width, setWidth] = useState(null);
  const [max, setMax] = useState(1000);
  const wrap = useRef(null), panel = useRef(null), handle = useRef(null), seq = useRef(0);
  const list = lists[week];
  const sel = list.find((s) => s.id === picked) ?? null;
  const setList = (f) => setLists((all) => all.map((l, i) => (i === week ? f(l) : l)));
  const mark = (ids, tag) => setMarks((m) => { const n = { ...m }; for (const id of ids) n[id] = [...new Set([...(n[id] ?? []), tag])]; return n; });

  const actions = {
    add: () => { const id = "n" + ++seq.current; setList((l) => [{ id, time: "Sat 10:00–16:00", who: "Open shift", role: "Unassigned", open: true }, ...l]); setPicked(id); setSaid("Open shift added on Saturday."); },
    dup: () => { if (!sel) return; const id = "n" + ++seq.current; setList((l) => { const i = l.findIndex((s) => s.id === sel.id); const c = [...l]; c.splice(i + 1, 0, { ...sel, id }); return c; }); setPicked(id); setSaid(`${sel.who}'s shift duplicated.`); },
    exp: () => { mark(list.map((s) => s.id), "CSV"); setSaid(`${list.length} shifts exported as CSV.`); },
    print: () => { mark(list.map((s) => s.id), "Printed"); setSaid(`Week of ${WEEKS[week].name} sent to the printer.`); },
    archive: () => { if (!sel) return; const i = list.findIndex((s) => s.id === sel.id); const rest = list.filter((s) => s.id !== sel.id); setList(() => rest); setPicked(rest[Math.min(i, rest.length - 1)]?.id ?? null); setSaid(`${sel.who}'s shift archived.`); },
  };

  // the panel's width: dragged by its handle (written straight to the element while dragging), or set by keys
  useIsoLayoutEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setMax(Math.round(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const shown = Math.min(width ?? max, max);
  const put = (w) => {
    const v = Math.round(Math.max(Math.min(MIN_W, max), Math.min(max, w)));
    if (panel.current) panel.current.style.width = v >= max ? "" : v + "px";
    handle.current?.setAttribute("aria-valuenow", String(v));
    handle.current?.setAttribute("aria-valuetext", `${v} pixels wide`);
    return v;
  };
  const drag = useRef(null);
  const onDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    drag.current = { x: e.clientX, w: panel.current.getBoundingClientRect().width, dir: rtl ? -1 : 1 };
    e.currentTarget.setAttribute("data-held", "");
  };
  const onMove = (e) => { const d = drag.current; if (d) d.v = put(d.w + (e.clientX - d.x) * d.dir); };
  const onUp = (e) => { const d = drag.current; drag.current = null; e.currentTarget.removeAttribute("data-held"); if (d?.v != null) setWidth(d.v >= max ? null : d.v); };
  const onKey = (e) => {
    const step = e.shiftKey ? 64 : 16;
    const k = { ArrowLeft: -step, ArrowRight: step, ArrowDown: -step, ArrowUp: step }[e.key];
    let v = null;
    if (k !== undefined) v = put(shown + (getComputedStyle(e.currentTarget).direction === "rtl" && e.key.startsWith("Arrow") && (e.key === "ArrowLeft" || e.key === "ArrowRight") ? -k : k));
    else if (e.key === "Home") v = put(MIN_W);
    else if (e.key === "End") v = put(max);
    if (v === null) return;
    e.preventDefault();
    setWidth(v >= max ? null : v);
  };

  const open = list.filter((s) => s.open).length;
  return (
    <>{sheetTag}
      <div className="ts-bgrp-demo" ref={wrap}>
        <section className="ts-bgrp-demo__panel" ref={panel} style={{ width: width == null ? undefined : shown }} aria-labelledby="ts-bgrp-demo-title">
          <div className="ts-bgrp-demo__head">
            <div>
              <div className="ts-bgrp-demo__eyebrow">Northwind · Lisbon depot</div>
              <h3 className="ts-bgrp-demo__title" id="ts-bgrp-demo-title">Schedule</h3>
            </div>
            <span className="ts-bgrp-demo__week">{WEEKS[week].name}</span>
          </div>
          <div className="ts-bgrp-demo__bar">
            <ButtonGroup label="Shift actions" spring={spring} attached={attached} size={size} forceState={forceState}>
              <Button variant="primary" priority={2} icon={<Icon name="plus" size={16} stroke={2.2} />} onClick={actions.add}>New shift</Button>
              <Button icon={<Icon name="copy" size={16} />} disabled={!sel || undefined} onClick={actions.dup}>Duplicate</Button>
              <Button icon={<Icon name="download" size={16} />} onClick={actions.exp}>Export CSV</Button>
              <Button icon={<Icon name="doc" size={16} />} onClick={actions.print}>Print rota</Button>
              <Button icon={<Icon name="archive" size={16} />} disabled={!sel || undefined} onClick={actions.archive}>Archive</Button>
            </ButtonGroup>
            <span className="ts-bgrp-demo__gap" />
            <span className="ts-bgrp-demo__barweek">{WEEKS[week].name}</span>
            <ButtonGroup label="Week" overflow="none" attached={attached} size={size}>
              <Button aria-label="Previous week" label="" style={{ paddingInline: 14 }} icon={<Icon name="chevronLeft" size={16} stroke={2.2} />} disabled={week === 0} onClick={() => { setWeek((w) => w - 1); setSaid(`Week of ${WEEKS[week - 1].name}.`); }} />
              <Button aria-label="Next week" label="" style={{ paddingInline: 14 }} icon={<Icon name="chevronRight" size={16} stroke={2.2} />} disabled={week === WEEKS.length - 1} onClick={() => { setWeek((w) => w + 1); setSaid(`Week of ${WEEKS[week + 1].name}.`); }} />
            </ButtonGroup>
          </div>
          <ul className="ts-bgrp-demo__list" aria-label={`Shifts, week of ${WEEKS[week].name}`}>
            {list.map((s) => (
              <li key={s.id}>
                <button type="button" className="ts-bgrp-demo__row" aria-pressed={s.id === picked} onClick={() => setPicked(s.id === picked ? null : s.id)}>
                  <span className="ts-bgrp-demo__time">{s.time}</span>
                  <span className="ts-bgrp-demo__who"><b>{s.who}</b><span>{s.role}</span></span>
                  <span className="ts-bgrp-demo__tags">
                    {s.open && <span className="ts-bgrp-demo__tag is-open">Open</span>}
                    {(marks[s.id] ?? []).map((t) => <span key={t} className="ts-bgrp-demo__tag"><Icon name="check" size={11} stroke={2.6} />{t}</span>)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="ts-bgrp-demo__foot"><span>{list.length} shifts{open ? ` · ${open} open` : ""}</span><span aria-hidden>{sel ? sel.who : "Nothing selected"}</span></div>
          <span className="ts-sr" aria-live="polite">{said}</span>
          <div ref={handle} className="ts-bgrp-demo__handle" role="separator" tabIndex={0} aria-orientation="vertical" aria-label="Panel width"
            aria-valuemin={Math.min(MIN_W, max)} aria-valuemax={max} aria-valuenow={shown} aria-valuetext={`${shown} pixels wide`}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}><i /></div>
        </section>
      </div>
    </>
  );
}
