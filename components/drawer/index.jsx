"use client";
import { cloneElement, forwardRef, isValidElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, useMotionValue, useTransform, animate, useDragControls } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, inertAttr, refOf, elementOf, flag, usePhrases, typeVar } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";
import { Art } from "../_shared/art.jsx";
import { useFocusTrap, useDismiss, useScrollLock, focusables } from "../_shared/overlay.jsx";
import { Button } from "../button/index.jsx";
import { useMedia, PHONE } from "../_shared/media.js";

// Every word the component writes itself; `labels` or a Phrasebook given to <Theme> replaces any of them.
const LABELS = {
  close: "Close",               // the Close (X) button's name
  sheetHeight: "Sheet height",  // the bottom sheet's grabber, a slider between half and full height
  fullHeight: "Full height",    // the grabber's value at full height
  halfHeight: "Half height",    // the grabber's value at half height
  panel: "Panel",               // the dialog's name when it has no title and triggerLabel is empty
  open: "Open",                 // the built-in trigger's word while triggerLabel is left at its default
};

const CSS = `
.ts-drawer-trigger{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 18px;border-radius:var(--ts-radius-md);
  font-family:var(--ts-font);font-size:15px;font-weight:600;cursor:pointer;color:var(--ts-ink);background:var(--ts-surface);box-shadow:inset 0 0 0 1px var(--ts-line)}
.ts-drawer-trigger:hover{background:var(--ts-surface2)}
.ts-drawer-trigger:focus-visible{outline:2px solid var(--ts-focus);outline-offset:2px}
.ts-drawer-trigger:disabled{opacity:.42;cursor:not-allowed}
.ts-drawer-count{display:grid;place-items:center;min-width:20px;height:20px;padding:0 6px;border-radius:99px;font-size:${typeVar("caption", "size")};background:var(--ts-accent);color:var(--ts-accent-ink)}
.ts-drawer-scrim{position:fixed;inset:0;z-index:110;background:color-mix(in srgb,var(--ts-bg) 60%,transparent)}
.ts-drawer{position:fixed;z-index:111;display:flex;flex-direction:column;box-sizing:border-box;font-family:var(--ts-font);color:var(--ts-ink);background:var(--ts-drawer-fill,var(--ts-surface));
  box-shadow:0 0 0 1px var(--ts-drawer-line,var(--ts-line)),0 30px 80px -20px color-mix(in srgb,var(--ts-bg) 70%,var(--ts-black) 30%);outline:none;touch-action:none}
/* promised variables are read, never declared here: --dr-r is the corner's private default by side.
   left and right are the screen's own sides: they do not swap in a right-to-left page */
.ts-drawer[data-side=right]{--dr-r:var(--ts-drawer-radius,calc(var(--ts-radius-lg) + 4px));top:0;right:0;bottom:0;width:min(var(--ts-drawer-width,var(--dr-w)),100vw);border-radius:var(--dr-r) 0 0 var(--dr-r)}
.ts-drawer[data-side=left]{--dr-r:var(--ts-drawer-radius,calc(var(--ts-radius-lg) + 4px));top:0;left:0;bottom:0;width:min(var(--ts-drawer-width,var(--dr-w)),100vw);border-radius:0 var(--dr-r) var(--dr-r) 0}
.ts-drawer[data-side=bottom]{--dr-r:var(--ts-drawer-radius,calc(var(--ts-radius-lg) + 6px));left:0;right:0;bottom:0;height:var(--dr-h,min(88vh,720px));max-height:100vh;margin:0 auto;max-width:640px;border-radius:var(--dr-r) var(--dr-r) 0 0}
.ts-drawer[data-side=bottom][data-size=sm]{height:auto;max-height:50vh}
/* a bottom sheet with no size hugs its content (up to 88% of the screen), so a short form opens fully with its footer in view */
.ts-drawer[data-side=bottom][data-hug]{height:auto;max-height:min(88vh,720px)}
.ts-drawer[data-side=bottom][data-hug] .ts-drawer__body,.ts-drawer[data-side=bottom][data-size=sm] .ts-drawer__body{flex:0 1 auto}
.ts-drawer__grip{display:flex;align-items:center;gap:10px;padding:16px 18px 12px;cursor:grab;user-select:none}
.ts-drawer__grip:active{cursor:grabbing}
.ts-drawer[data-busy=true] .ts-drawer__grip{cursor:default}
.ts-drawer[data-side=bottom] .ts-drawer__grip{flex-direction:column;align-items:stretch;padding-top:8px}
.ts-drawer__bar{align-self:center;width:40px;height:5px;border-radius:99px;background:color-mix(in srgb,var(--ts-ink) 22%,transparent);margin-bottom:8px}
/* with half / full stops the grabber is a keyboard slider; same footprint as the bare bar */
.ts-drawer__handle{position:relative;align-self:center;display:grid;place-items:center;margin-top:-8px;padding:8px 12px;border-radius:99px;outline:none}
.ts-drawer__handle::before{content:"";position:absolute;inset:0 -10px -24px}
.ts-drawer__handle .ts-drawer__bar{margin-bottom:0}
.ts-drawer__handle:focus-visible{outline:2px solid var(--ts-focus);outline-offset:-2px}
.ts-drawer__row{flex:1;min-width:0;display:flex;align-items:center;gap:10px}
.ts-drawer__row.has-desc{align-items:flex-start}
.ts-drawer__heading{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.ts-drawer__title{margin:0;font-size:${typeVar("h4", "size")};font-weight:650;letter-spacing:${typeVar("h4", "tracking")}}
.ts-drawer__desc{margin:0;font-size:${typeVar("body", "size")};line-height:1.45;color:var(--ts-ink2)}
.ts-drawer__x{all:unset;margin-inline-start:auto;display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:var(--ts-radius-sm);color:var(--ts-ink2);cursor:pointer}
.ts-drawer__x:hover{color:var(--ts-ink);background:var(--ts-surface2)}
.ts-drawer__x:focus-visible{outline:2px solid var(--ts-focus);outline-offset:1px}
.ts-drawer__x:disabled{opacity:.42;cursor:not-allowed;background:none}
.ts-drawer__body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:4px 18px 12px;display:flex;flex-direction:column;gap:var(--ts-drawer-gap,10px);touch-action:pan-y}
.ts-drawer__item{display:flex;align-items:center;gap:12px;padding:10px;border-radius:var(--ts-radius-md);background:var(--ts-surface2)}
.ts-drawer__thumb{width:56px;height:56px;flex:none;border-radius:var(--ts-radius-sm)}
.ts-drawer__meta{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.ts-drawer__meta b{font-size:${typeVar("body", "size")};font-weight:600}
.ts-drawer__meta span{font-size:${typeVar("small", "size")};color:var(--ts-ink2)}
.ts-drawer__price{font-family:var(--ts-font-mono);font-size:${typeVar("body", "size")}}
.ts-drawer__foot{padding:14px 18px 18px;border-top:1px solid var(--ts-drawer-line,var(--ts-line));display:flex;flex-direction:column;gap:12px}
.ts-drawer__sum{display:flex;justify-content:space-between;font-size:${typeVar("body", "size")}}
.ts-drawer__sum b{font-family:var(--ts-font-mono)}
.ts-drawer__foot .ts-btn{width:100%}
.ts-drawer[data-side=bottom] .ts-drawer__foot{padding-bottom:calc(18px + env(safe-area-inset-bottom))}
/* phones: a drawer becomes a bottom sheet that hugs its content, with a full-width drag strip (sheetOnPhone);
   a side drawer that stays a side drawer leaves a strip of page to tap */
@media (max-width:640px){
  .ts-drawer[data-side=bottom]{height:auto;max-height:min(88vh,720px);max-height:min(88dvh,720px);--dr-r:var(--ts-drawer-radius,calc(var(--ts-radius-lg) + 8px))}
  .ts-drawer[data-side=bottom][data-size=lg]{height:94vh;height:94dvh;max-height:none}
  .ts-drawer[data-side=bottom] .ts-drawer__grip{padding:8px 16px 10px}
  .ts-drawer[data-side=bottom] .ts-drawer__body{flex:0 1 auto;min-height:0;padding:4px 16px 12px}
  .ts-drawer[data-side=bottom] .ts-drawer__foot{padding:14px 16px calc(16px + env(safe-area-inset-bottom))}
  .ts-drawer[data-side=left],.ts-drawer[data-side=right]{width:min(var(--ts-drawer-width,var(--dr-w)),calc(100vw - 48px))}
  .ts-drawer[data-side=left] .ts-drawer__grip,.ts-drawer[data-side=right] .ts-drawer__grip{padding-top:max(16px,env(safe-area-inset-top))}
}
@media (max-width:640px),(pointer:coarse){.ts-drawer__x{width:44px;height:44px;margin-block:-6px;margin-inline:auto -6px}}
`;
registerStyles("ts-drawer", CSS);

const SIZES = { sm: 320, md: 400, lg: 560 };
const HEIGHTS = { md: "min(88vh,720px)", lg: "94vh" };

/** The gallery's sample: a cart. Shown only with `demo` when no children and no footer are passed. */
const ITEMS = [
  { art: "night-bloom", name: "Night Bloom print", meta: "A2 · Matte", price: 64 },
  { art: "citrine", name: "Citrine print", meta: "A3 · Gloss", price: 42 },
  { art: "tidal", name: "Tidal Static print", meta: "A2 · Matte", price: 64 },
];

const setRef = (r, el) => { if (typeof r === "function") r(el); else if (r) r.current = el; };
// a ref, an element, a selector or a function returning one of those
const resolveEl = (t) => {
  const v = typeof t === "function" ? t() : t;
  if (!v) return null;
  if (typeof v === "string") return document.querySelector(v);
  return "current" in v && !(v instanceof Element) ? v.current : v;
};

/** Make everything outside the given elements inert while active. Only touches elements it changed itself. */
function useInertOutside(refs, active, holdFocus) {
  useIsoLayoutEffect(() => {
    const els = refs.map((r) => r.current).filter(Boolean);
    if (!active || !els.length) return;
    const keep = new Set();
    for (const el of els) for (let n = el; n; n = n.parentElement) keep.add(n);
    const changed = [];
    for (const el of els) {
      for (let n = el; n && n.parentElement && n !== document.body; n = n.parentElement) {
        for (const sib of n.parentElement.children) {
          if (keep.has(sib) || sib.inert || /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(sib.tagName)) continue;
          sib.inert = true;
          changed.push(sib);
        }
      }
    }
    if (!els.some((el) => el.contains(document.activeElement))) holdFocus?.current?.focus({ preventScroll: true });
    return () => changed.forEach((s) => { s.inert = false; });
  }, [active]);
}

/** Focus on close: `returnFocusTo`, else the trigger, else what had focus before opening, else the nearest control
 *  still on the page where the opener stood. Leaves focus alone if it already moved somewhere else on purpose.
 *  Call before useInertOutside: it reads the opener before the page is made inert. */
function useReturnFocus(open, trigger, returnFocusTo, inside) {
  const live = useRef({});
  live.current = { returnFocusTo, inside };
  useIsoLayoutEffect(() => {
    if (!open) return;
    const ae = document.activeElement;
    const opener = ae && ae !== document.body && !inside(ae) ? ae : null;
    const origin = opener ?? trigger.current;
    const chain = [];
    for (let n = origin?.parentElement; n && n !== document.body; n = n.parentElement) chain.push(n);
    const at = origin?.getBoundingClientRect();
    return () => {
      const { returnFocusTo: pref, inside: isIn } = live.current;
      if (pref === false) return;
      const trig = trigger.current;
      requestAnimationFrame(() => {
        const now = document.activeElement;
        if (now && now !== document.body && !isIn(now)) return;
        const tryFocus = (el) => {
          if (!el || !el.isConnected || isIn(el) || el.inert || el.closest?.("[inert]")) return false;
          el.focus?.({ preventScroll: true });
          return document.activeElement === el;
        };
        if ([resolveEl(pref), trig, opener].some(tryFocus)) return;
        const dist = (el) => { if (!at) return 0; const r = el.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - at.left - at.width / 2, r.top + r.height / 2 - at.top - at.height / 2); };
        for (const n of chain) {
          if (!n.isConnected) continue;
          const list = focusables(n).filter((el) => !isIn(el)).sort((a, b) => dist(a) - dist(b));
          if (list.some(tryFocus)) return;
        }
      });
    };
  }, [open]);
}

/**
 * Drawer — side sheet (left / right) or bottom sheet. Drag the header to throw it closed:
 * the release decides by distance and velocity, so a quick flick closes it and a slow half-drag
 * springs back. The bottom sheet also snaps between half and full height. The scrim fades with the drag.
 * It is a modal dialog: focus is trapped, the page behind is inert and its scroll locked, Escape and a press
 * outside close it (`closeOnEscape` / `closeOnOutside` switch them off), and the Close button and Escape are the
 * keyboard and button paths for everything the drag does.
 * The bottom sheet's grabber is a slider (arrow keys / Enter step half <-> full), and focus moving
 * onto something below the fold at half height raises the sheet to full, as a native sheet does.
 * Reopening mid-close carries on from where it is. Reduced motion: a short fade instead of the slide;
 * dragging still follows the finger and settles with no bounce.
 * On phones a drawer becomes a bottom sheet that hugs its content and clears the home indicator
 * (`sheetOnPhone={false}` keeps a side drawer, never wider than the screen minus a 48px strip).
 *
 * Content: `title` and `description` head it, `children` are the scrolling body and `footer` the pinned actions
 * (a node or ({ close, busy }) => node; children take the same function form). `size` sm / md / lg (or `width`
 * in px for side sheets). `busy` is the caller's own busy flag: nothing closes the drawer until it clears
 * (`closeWhileBusy` allows it), and while it animates out its contents are inert so a second press cannot fire.
 * `demo` shows the gallery's cart when there are no children and no footer.
 * Open state: `open` / `defaultOpen` / `onOpenChange(open, reason)`. `trigger` is your element (cloned with a ref
 * and onClick), a render function `(props) => node`, or null; with `open` passed and no `trigger` no built-in
 * button is rendered. Focus lands on an element marked data-autofocus, else the Close button; on close it goes to
 * `returnFocusTo`, else the trigger, else what had focus before, else the nearest control still on the page.
 * The ref, `className`, `style` and other props go to the dialog panel (rendered only while open or closing).
 * `labels` replaces the words the drawer writes itself (the Close button's name, the grabber's name and values,
 * the dialog's fallback name); a Phrasebook on <Theme> does the same for a whole app.
 */
export const Drawer = forwardRef(function Drawer({
  side = "right",
  size,
  width = 400,
  snapPoints = true,
  sheetOnPhone = true,
  title = "",
  description = "",
  children,
  footer,
  triggerLabel = "Open",
  triggerIcon = "none",
  trigger: triggerGiven,
  closeThreshold = 0.35,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onClose,
  closeOnEscape = true,
  closeOnOutside = true,
  showClose = true,
  busy = false,
  closeWhileBusy = false,
  disabled = false,
  returnFocusTo,
  demo = false,
  forceState,
  labels,
  className,
  style,
  ...rest
}, ref) {
  // an element trigger written in a server component may arrive lazy: read it before it is inspected or cloned
  const triggerProp = elementOf(triggerGiven);
  const sheetTag = useStyles("ts-drawer", CSS);
  const say = usePhrases("drawer", LABELS, labels);
  const reduce = useReducedMotion();
  const uid = useId();
  const panel = useRef(null);
  const scrimRef = useRef(null);
  const trigger = useRef(null);
  const dragControls = useDragControls();
  const [openState, setOpenState] = useState(defaultOpen || forceState === "open");
  const controlled = openProp !== undefined;
  const open = controlled ? !!openProp : openState;
  const [mounted, setMounted] = useState(open);
  const phone = useMedia(PHONE);
  const sheet = phone && sheetOnPhone ? "bottom" : side === "left" ? "left" : side === "bottom" ? "bottom" : "right";
  const vertical = sheet === "bottom";
  const dir = sheet === "left" ? -1 : 1; // which way "closed" is along the axis
  const offset = useMotionValue(10000);
  const fade = useMotionValue(1); // reduced motion fades the panel in and out instead of sliding it
  const sizeRef = useRef(0);
  const half = useRef(0);
  const [stop, setStop] = useState(null); // "half" | "full" when the sheet has both stops, else null
  const [dragging, setDragging] = useState(false); // for data-dragging only: set at the drag's start and end, never per frame
  const openRef = useRef(open);
  openRef.current = open;
  // the dialog's name when it has no title: the trigger's label, unless it is the default word. "Open" names a
  // button, not a panel, and with your own trigger or none it is never shown at all.
  // left at its default, the trigger's word is the `open` label, so it is translated with the drawer's other words
  const ownLabel = triggerLabel !== LABELS.open;
  const fallbackName = (ownLabel && triggerLabel) || say("panel");
  const busyRef = useRef(busy);
  busyRef.current = busy && !closeWhileBusy;
  const progress = useTransform(offset, (v) => 1 - Math.min(1, Math.max(0, (v * dir) / (sizeRef.current || 1))));
  const scrimOpacity = useTransform([progress, fade], ([p, f]) => p * f);
  const showDemo = demo && children === undefined && footer === undefined;
  const setPanel = useCallback((el) => { panel.current = el; setRef(ref, el); }, [ref]);
  useEffect(() => { if (forceState === "open" && !controlled) setOpenState(true); }, [forceState]);

  const setOpen = (v, why) => {
    if (v && disabled) return;
    if (v === openRef.current) return;
    openRef.current = v;
    if (!controlled) setOpenState(v);
    onOpenChange?.(v, why);
    if (!v) onClose?.(why);
  };
  const flingV = useRef(0); // release velocity carried into the close animation

  const spring = (v = 0) => (reduce ? { duration: 0.16 } : { type: "spring", stiffness: 420, damping: 40, velocity: v });
  const closedAt = () => dir * sizeRef.current;
  const snapTo = (name, v = 0) => { setStop(name); return animate(offset, name === "full" ? 0 : half.current, spring(v)); };

  useEffect(() => { if (open) setMounted(true); }, [open]);
  useIsoLayoutEffect(() => {
    if (!mounted || !panel.current) return;
    const r = panel.current.getBoundingClientRect();
    sizeRef.current = vertical ? r.height : r.width;
    // a half-height stop only helps a tall sheet; a short one opens fully so its footer stays in view
    half.current = vertical && snapPoints && r.height > innerHeight * 0.6 ? Math.round(r.height * 0.45) : 0;
    setStop(half.current ? "half" : null);
    if (open) {
      if (reduce) { offset.set(half.current); fade.set(0); animate(fade, 1, { duration: 0.16 }); }
      else { fade.set(1); offset.set(closedAt()); animate(offset, half.current, spring()); }
    }
  }, [mounted, sheet]);
  // open changed while mounted: close runs the exit (then unmounts); a reopen mid-close carries on from where it is
  const wasOpen = useRef(open);
  useIsoLayoutEffect(() => {
    if (open && !wasOpen.current && mounted && panel.current) {
      if (reduce) animate(fade, 1, { duration: 0.16 });
      else { fade.set(1); setStop(half.current ? "half" : null); animate(offset, half.current, spring(offset.getVelocity())); }
    } else if (!open && wasOpen.current && mounted) {
      const v = flingV.current;
      flingV.current = 0;
      const out = reduce ? animate(fade, 0, { duration: 0.16 }) : animate(offset, closedAt(), { ...spring(v), stiffness: 500 });
      // a reopen stops this animation (which still resolves): only unmount if we're still closed
      out.then(() => { if (!openRef.current) setMounted(false); });
    }
    wasOpen.current = open;
  }, [open]);

  const close = (why, v = 0) => {
    if (why === "escape" && !closeOnEscape) return false;
    if (why === "outside" && !closeOnOutside) return false;
    if (why !== "footer" && busyRef.current) return false;   // "footer": the caller's own close(), their call
    flingV.current = v;
    setOpen(false, why);
    return true;
  };
  // keyboard route to the stops: the grabber is a slider
  const onHandleKey = (e) => {
    const k = e.key;
    const next = k === "ArrowUp" || k === "ArrowRight" || k === "PageUp" || k === "End" ? "full"
      : k === "ArrowDown" || k === "ArrowLeft" || k === "PageDown" || k === "Home" ? "half"
      : k === "Enter" || k === " " ? (stop === "full" ? "half" : "full") : null;
    if (!next) return;
    e.preventDefault();
    if (next !== stop) snapTo(next);
  };
  // at half height the lower part of the sheet is below the screen: if focus moves onto something
  // down there (Tab to Checkout), raise the sheet to full rather than leave focus on a hidden control
  const onFocus = (e) => {
    rest.onFocus?.(e);
    if (stop !== "half" || e.target === panel.current) return;
    const r = e.target.getBoundingClientRect();
    const restBottom = r.bottom - offset.get() + half.current; // where it sits once the sheet settles at half
    if (restBottom > (window.visualViewport?.height ?? innerHeight) - 8) snapTo("full");
  };
  const live = open && mounted;
  // first focus: an element the caller marked with data-autofocus, else the Close button, else the first control
  useIsoLayoutEffect(() => {
    const el = panel.current;
    if (!live || !el) return;
    el.querySelectorAll("[data-ts-drawer-first]").forEach((n) => n.removeAttribute("data-ts-drawer-first"));
    const first = el.querySelector("[data-autofocus]") ?? el.querySelector(".ts-drawer__x:not(:disabled)");
    first?.setAttribute("data-ts-drawer-first", "");
  }, [live]);
  useFocusTrap(panel, live, { initial: "[data-ts-drawer-first]", restore: false });
  useDismiss(open, (why) => close(why), [panel]);
  useScrollLock(open);
  const inside = (el) => !!panel.current?.contains(el);
  useReturnFocus(live, trigger, returnFocusTo, inside);
  useInertOutside([scrimRef, panel], live, panel);
  // Close is switched off while busy, and a focused control that turns disabled drops focus to the page. The panel
  // takes it for that time and hands it back when busy clears, unless the reader has moved on meanwhile.
  const locked = busy && !closeWhileBusy;
  const xRef = useRef(null);
  const handed = useRef(false);
  useIsoLayoutEffect(() => {
    const el = panel.current, x = xRef.current;
    if (!live || !el) { handed.current = false; return; }
    const at = el.ownerDocument.activeElement;
    if (locked) { if (x && at === x) { el.focus({ preventScroll: true }); handed.current = true; } }
    else { if (handed.current && x && at === el) x.focus({ preventScroll: true }); handed.current = false; }
  }, [locked, live]);

  // release velocity from our own samples of the offset over the last ~100 ms
  const samples = useRef([]);
  const onDrag = () => {
    const now = performance.now();
    samples.current = [...samples.current.filter((s) => now - s.t < 120), { t: now, v: offset.get() }];
  };
  const releaseVelocity = () => {
    const now = performance.now(), list = samples.current.filter((s) => now - s.t < 120);
    samples.current = [];
    if (list.length < 2) return 0;
    const a = list[0], b = list[list.length - 1];
    return ((b.v - a.v) / Math.max(8, b.t - a.t)) * 1000;
  };
  const onDragStart = (...a) => { rest.onDragStart?.(...a); setDragging(true); };
  const onDragEnd = () => {
    setDragging(false);
    const v = releaseVelocity();
    const pos = offset.get() * dir;           // distance from fully open toward closed
    const vel = v * dir;                      // positive = moving toward closed
    const back = (to, name) => (name ? snapTo(name, v) : animate(offset, to, spring(v)));
    if (vertical && snapPoints && half.current) {
      // three stops: full (0), half, closed; velocity picks the direction, distance picks the nearest
      const stops = [0, half.current, sizeRef.current];
      if (vel > 900) return pos < half.current - 20 ? snapTo("half", v) : close("drag", v) || back(half.current, "half");
      if (vel < -900) return snapTo("full", v);
      const near = stops.reduce((a, b) => (Math.abs(b - pos) < Math.abs(a - pos) ? b : a));
      return near === sizeRef.current ? close("drag", v) || back(half.current, "half") : snapTo(near === 0 ? "full" : "half", v);
    }
    if (vel > 600 || pos > sizeRef.current * closeThreshold) { if (!close("drag", v)) back(0); }
    else back(0);
  };

  const slot = (v) => (typeof v === "function" ? v({ close: () => close("footer"), busy }) : v);
  const doOpen = () => setOpen(true, "trigger");
  const triggerProps = { ref: trigger, onClick: doOpen, "aria-haspopup": "dialog", "aria-expanded": open, disabled: disabled || undefined };
  let triggerEl = null;
  if (typeof triggerProp === "function") triggerEl = triggerProp(triggerProps);
  else if (isValidElement(triggerProp)) {
    const own = triggerProp.props;
    triggerEl = cloneElement(triggerProp, {
      ref: (el) => { trigger.current = el; setRef(refOf(triggerProp), el); },
      onClick: (e) => { own.onClick?.(e); if (!e?.defaultPrevented) doOpen(); },
      "aria-haspopup": "dialog",
      "aria-expanded": open,
      ...(disabled ? { disabled: true } : null),
    });
  } else if (triggerProp !== null && !(controlled && triggerProp === undefined)) {   // opened by state: no built-in button
    const icon = triggerIcon && triggerIcon !== "none" ? triggerIcon : showDemo ? "bookmark" : null;
    triggerEl = (
      <button ref={trigger} type="button" className="ts-drawer-trigger" onClick={doOpen} aria-haspopup="dialog" aria-expanded={open} disabled={disabled}>
        {icon && <Icon name={icon} size={17} />}{ownLabel ? triggerLabel : say("open")}{showDemo && <span className="ts-drawer-count">{ITEMS.length}</span>}
      </button>
    );
  }

  const isBusy = busy;
  const heading = title || description || showClose;
  const sizeName = SIZES[size] ? size : undefined;
  const w = sizeName ? SIZES[sizeName] : width;
  return (
    <>{sheetTag}
      {triggerEl}
      {mounted && (
        <>
          <motion.div ref={scrimRef} className="ts-drawer-scrim" style={{ opacity: scrimOpacity }} aria-hidden />
          <motion.div
            {...rest}
            ref={setPanel}
            className={"ts-drawer" + (className ? " " + className : "")}
            data-side={sheet}
            data-size={sizeName}
            data-hug={(vertical && !sizeName && !showDemo) || undefined}
            data-busy={isBusy || undefined}
            data-open={flag(open)}
            data-loading={flag(isBusy)}
            data-dragging={flag(dragging)}
            role="dialog"
            aria-modal="true"
            aria-labelledby={rest["aria-labelledby"] ?? (title ? uid + "t" : undefined)}
            aria-label={rest["aria-label"] ?? (title ? undefined : fallbackName)}
            aria-describedby={rest["aria-describedby"] ?? (description ? uid + "d" : undefined)}
            aria-busy={isBusy || undefined}
            tabIndex={-1}
            // closing: the contents can't be pressed again while the panel slides away
            {...inertAttr(!open)}
            style={{ ...style, "--dr-w": w + "px", ...(vertical && sizeName && HEIGHTS[sizeName] ? { "--dr-h": HEIGHTS[sizeName] } : null), [vertical ? "y" : "x"]: offset, opacity: fade }}
            drag={vertical ? "y" : "x"}
            dragControls={dragControls}
            dragListener={false}
            dragMomentum={false}
            dragElastic={0}
            dragConstraints={vertical ? { top: 0, bottom: sizeRef.current || 2000 } : dir > 0 ? { left: 0, right: sizeRef.current || 2000 } : { left: -(sizeRef.current || 2000), right: 0 }}
            onDrag={onDrag}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onFocus={onFocus}
          >
            {(heading || vertical) && (
              <div className="ts-drawer__grip" onPointerDown={(e) => { if (!e.target.closest("button,a,input,select,textarea,[role=slider]") && !busyRef.current) dragControls.start(e); }}>
                {vertical && stop ? (
                  <span className="ts-drawer__handle" role="slider" tabIndex={0} aria-label={say("sheetHeight")} aria-orientation="vertical"
                    aria-valuemin={0} aria-valuemax={1} aria-valuenow={stop === "full" ? 1 : 0} aria-valuetext={stop === "full" ? say("fullHeight") : say("halfHeight")}
                    onKeyDown={onHandleKey}>
                    <span className="ts-drawer__bar" aria-hidden />
                  </span>
                ) : vertical && <span className="ts-drawer__bar" aria-hidden />}
                {heading && (
                  <div className={"ts-drawer__row" + (description ? " has-desc" : "")}>
                    {(title || description) && (
                      <div className="ts-drawer__heading">
                        {title && <h2 id={uid + "t"} className="ts-drawer__title">{title}</h2>}
                        {description && <p id={uid + "d"} className="ts-drawer__desc">{description}</p>}
                      </div>
                    )}
                    {showClose && <button ref={xRef} type="button" className="ts-drawer__x" aria-label={say("close")} disabled={locked} onClick={() => close("button")}><Icon name="x" size={16} stroke={2} /></button>}
                  </div>
                )}
              </div>
            )}
            {showDemo ? (
              <>
                <div className="ts-drawer__body">
                  {ITEMS.map((it) => (
                    <div key={it.name} className="ts-drawer__item">
                      <Art art={it.art} lite className="ts-drawer__thumb" />
                      <div className="ts-drawer__meta"><b>{it.name}</b><span>{it.meta}</span></div>
                      <span className="ts-drawer__price">${it.price}</span>
                    </div>
                  ))}
                </div>
                <div className="ts-drawer__foot">
                  <div className="ts-drawer__sum"><span>Subtotal</span><b>${ITEMS.reduce((s, i) => s + i.price, 0)}</b></div>
                  <Button label="Checkout" fullWidth simulate />
                </div>
              </>
            ) : (
              <>
                {children !== undefined && children !== null && <div className="ts-drawer__body">{slot(children)}</div>}
                {footer !== undefined && footer !== null && <div className="ts-drawer__foot">{slot(footer)}</div>}
              </>
            )}
          </motion.div>
        </>
      )}
    </>
  );
});
