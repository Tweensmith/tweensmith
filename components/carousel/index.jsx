"use client";
import { Children, forwardRef, useEffect, useId, useRef, useState } from "react";
import { Button } from "../button/index.jsx";
import { Icon } from "../_shared/icons.jsx";
import { flag, registerStyles, useStyles, useIsoLayoutEffect, usePhrases, useReducedMotion, inertAttr } from "../_shared/theme.jsx";
import { createTrack, bindDrag, bindWheel } from "../_shared/track.js";

/**
 * Carousel — flat slides in a row: drag, snap, loop, arrows, dots. It knows where it will come to rest the moment it
 * is let go: the release speed (the last 80ms of the hand, capped) is projected forward, the slide to land on is
 * picked, and ONE spring runs there, starting at the hand's own speed. The dots, the count and the arrows change at
 * that moment, not when the row arrives. A slow drag past half a slide advances one; a flick may pass up to
 * `maxFlick`. The movement is the shared engine in _shared/track.js; this file only measures slides and draws.
 *
 * Held, the row follows the pointer exactly (written on each pointer move, no easing). The first 6px decide the
 * direction: a mostly vertical move is the page's scroll and is never captured (touch-action: pan-y). A drag that
 * moved swallows the click under it; a press that did not move works the link or button it landed on. A press on a
 * moving row catches it. A sideways trackpad swipe or Shift + wheel moves the row and lands as its push fades; a
 * vertical wheel is never taken.
 *
 * Ends: without `loop` the row gives past the first and last slide (the further, the stiffer) and springs back; the
 * arrow at an end is disabled. With `loop` it goes round with no cloned slides: in a loop each slide is placed by its
 * own transform at the turn of the row where it can be seen, so the DOM holds each slide once (ids, form fields and
 * what a screen reader counts are never doubled). Reading order and Tab order are the slides' own order, 1 to n; a
 * loop needs the slides to be wider together than the view plus the widest slide, and below that it does not loop.
 *
 * Focus: the region itself is a tab stop (its ring is the focus state) and takes the arrow keys, Home, End, Page Up
 * and Page Down while focus is anywhere inside it, except in a field or a control that uses arrow keys itself. Slides
 * that are not wholly in view at the landing are inert, so Tab only reaches what can be seen, and focus in a slide
 * about to leave is moved to the region first. A press on a peeking slide brings it in.
 *
 * Autoplay (`autoplay` ms): the current dot fills as the time passes; that fill is the timer, so every wait (a
 * pointer over it, keyboard focus inside, a finger down, a hidden tab, off screen) pauses it where it is. It stops for
 * good once the reader moves the row; Pause / Play is always shown. It never starts under reduced motion.
 * Reduced motion: a drag still follows the hand; on release and for arrows, dots and keys the row goes to its place
 * at once and the slides fade in over 0.2s instead of travelling.
 * `forceState`: "active" holds the row mid-drag between the first two slides, "focus" shows the region's ring,
 * "disabled" stops it.
 */

// Every word the carousel says, in English. An app changes one with `labels`, or all of them with a Phrasebook on
// <Theme>. {index} is the slide's number from 1, {count} how many there are. A function given in `labels` (the old
// form) is still called with (index, count).
const WORDS = {
  carousel: "carousel",
  slide: "slide",
  name: "Slides",
  previous: "Previous slide",
  next: "Next slide",
  pause: "Pause",
  play: "Play",
  dots: "Choose a slide",
  hint: "Arrow keys move between slides.",
  slideOf: "{index} of {count}",
  goTo: "Slide {index} of {count}",
  announce: "Slide {index} of {count}",
};
// what the reader does themselves: these speak, and stop autoplay for good
const READER = new Set(["drag", "wheel", "key", "arrow", "dot", "press"]);
// controls that use the arrow keys themselves keep them
const OWN_KEYS = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="listbox"],[role="tablist"],[role="radiogroup"],[role="menu"],[role="menubar"],[role="grid"],[role="tree"],[role="spinbutton"],[role="combobox"]';
const GLIDE = 0.2;        // s: how far a release coasts in the projection
const FLICK = 300;        // px/s: from here a release always lands ahead of its motion
const MAX_SPEED = 6000;   // px/s: the release speed cap
const mod = (a, n) => ((a % n) + n) % n;

const CSS = `
.ts-car{--car-gap:var(--ts-carousel-gap,16px);--car-per:var(--ts-carousel-per,1);--car-radius:var(--ts-carousel-radius,var(--ts-radius-lg));--car-ring:6px;--car-dot-width:var(--ts-carousel-dot-width,18px);--car-dot-height:var(--ts-carousel-dot-height,3px);
  position:relative;display:flex;flex-direction:column;gap:14px;width:100%;min-width:0;box-sizing:border-box;container:ts-car / inline-size;
  color:var(--ts-ink);font-family:var(--ts-font);outline:none;border-radius:var(--car-radius)}
.ts-car:focus-visible,.ts-car[data-focus]{outline:2px solid var(--ts-focus);outline-offset:var(--car-ring)}
.ts-car__view{position:relative;overflow:hidden;overflow:clip;touch-action:pan-y;-webkit-tap-highlight-color:transparent}
.ts-car[data-grab] .ts-car__view{cursor:grab}
.ts-car[data-drag] .ts-car__view{cursor:grabbing}
.ts-car[data-drag] .ts-car__track{-webkit-user-select:none;user-select:none}
.ts-car__view img{-webkit-user-drag:none}
.ts-car__track{--car-step:calc((100% + var(--car-gap)) / var(--car-per));position:relative;display:flex;gap:var(--car-gap);
  transform:translate3d(calc(var(--car-shift,0px) - var(--car-i,0) * var(--car-step)),0,0)}
.ts-car__track:dir(rtl){transform:translate3d(calc(var(--car-i,0) * var(--car-step) - var(--car-shift,0px)),0,0)}
.ts-car[data-align=center] .ts-car__track{--car-shift:calc((100% - (100% - (var(--car-per) - 1) * var(--car-gap)) / var(--car-per)) / 2)}
.ts-car[data-auto] .ts-car__track{transform:none}
.ts-car__slide{position:relative;flex:0 0 calc((100% - (var(--car-per) - 1) * var(--car-gap)) / var(--car-per));min-width:0;box-sizing:border-box}
.ts-car[data-auto] .ts-car__slide{flex:0 0 auto}
.ts-car__bar{display:flex;align-items:center;gap:10px;min-height:34px}
.ts-car__dots{display:flex;flex-wrap:wrap;align-items:center;margin-inline-end:auto;min-width:0}
.ts-car__dot{all:unset;position:relative;box-sizing:border-box;display:grid;place-items:center;width:calc(var(--car-dot-width) + 8px);height:28px;cursor:pointer;
  border-radius:var(--ts-radius-sm);-webkit-tap-highlight-color:transparent}
.ts-car__dot i{position:relative;display:block;width:var(--car-dot-width);height:var(--car-dot-height);border-radius:99px;overflow:hidden;
  background:color-mix(in srgb,var(--ts-ink) 20%,transparent);transition:background-color .2s cubic-bezier(.2,.8,.2,1)}
.ts-car__dot:hover i{background:color-mix(in srgb,var(--ts-ink) 38%,transparent)}
.ts-car__dot[aria-current=true] i{background:var(--ts-ink)}
.ts-car[data-playing] .ts-car__dot[aria-current=true] i{background:color-mix(in srgb,var(--ts-ink) 28%,transparent)}
.ts-car__dot b{position:absolute;inset:0;border-radius:inherit;background:var(--ts-ink);transform:scaleX(0);transform-origin:0 50%}
.ts-car__dot b:dir(rtl){transform-origin:100% 50%}
.ts-car__dot:focus-visible{outline:2px solid var(--ts-focus);outline-offset:1px}
.ts-car__dot:disabled{cursor:default}
@keyframes ts-car-fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.ts-car__count{font:500 12px/1 var(--ts-font-mono);letter-spacing:.04em;font-variant-numeric:tabular-nums;color:var(--ts-ink2);white-space:nowrap;padding-inline:4px}
.ts-car__arrows{display:flex;gap:8px}
.ts-car__btn{padding:0!important;width:calc(34px * var(--ts-size,1))!important}
.ts-car__btn:dir(rtl) svg{transform:scaleX(-1)}
.ts-car[data-disabled] .ts-car__bar{opacity:.42}
.ts-car[data-disabled] .ts-car__view{cursor:default}
@container ts-car (max-width:479px){.ts-car__count{display:none}}
@media (max-width:640px),(pointer:coarse){
  .ts-car__dot{width:44px;height:44px}
  .ts-car__btn{width:44px!important}
}
@media (prefers-reduced-motion:reduce){.ts-car__dot i{transition:none}}
@media (forced-colors:active){
  .ts-car__dot i{height:7px;border:1px solid;box-sizing:border-box}
  .ts-car__dot[aria-current=true] i{border-width:3.5px}
}
@media print{
  .ts-car{outline:none}
  .ts-car__bar{display:none}
  .ts-car__view{overflow:visible}
  .ts-car__track{transform:none!important;flex-direction:column}
  .ts-car__slide{transform:none!important;flex:none!important;width:auto;break-inside:avoid}
}

.ts-car-demo{width:min(1080px,100%);container:ts-car-demo / inline-size;color:var(--ts-ink);font-family:var(--ts-font);text-align:left}
.ts-car-demo__head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:20px}
.ts-car-demo__brand{display:inline-flex;align-items:center;gap:9px;font:600 11px/1 var(--ts-font-mono);letter-spacing:.14em;text-transform:uppercase;color:var(--ts-ink2)}
.ts-car-demo__mark{width:18px;height:18px;border-radius:6px;background:var(--ts-accent);display:grid;place-items:center}
.ts-car-demo__mark::after{content:"";width:6px;height:6px;border-radius:2px;background:var(--ts-accent-ink);rotate:45deg}
.ts-car-demo__title{margin:10px 0 0;font-size:clamp(26px,3vw,34px);line-height:1.05;font-weight:660;letter-spacing:-0.035em}
.ts-car-demo__all{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:550;color:var(--ts-ink);text-decoration:none;border-radius:var(--ts-radius-sm);white-space:nowrap;min-height:44px}
.ts-car-demo__all:hover{text-decoration:underline;text-underline-offset:3px}
.ts-car-demo__all:focus-visible,.ts-car-demo__more:focus-visible{outline:2px solid var(--ts-focus);outline-offset:3px}
.ts-car-demo__card{position:relative;container:ts-car-card / inline-size;height:100%;box-sizing:border-box;border-radius:var(--ts-radius-lg);background:var(--ts-surface);overflow:hidden}
.ts-car-demo__card::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--ts-line);pointer-events:none}
.ts-car-demo__in{display:grid;grid-template-columns:minmax(0,1fr);height:100%}
.ts-car-demo__art{position:relative;height:196px;overflow:hidden;background-color:color-mix(in srgb,var(--ts-ink) 3.5%,var(--ts-surface));
  background-image:radial-gradient(color-mix(in srgb,var(--ts-ink) 12%,transparent) 1px,transparent 1.4px);background-size:18px 18px;background-position:9px 9px;
  border-bottom:1px solid var(--ts-line)}
.ts-car-demo__body{display:grid;align-content:start;gap:10px;padding:20px 22px 22px}
.ts-car-demo__meta{display:flex;align-items:center;gap:10px;font:500 11px/1 var(--ts-font-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--ts-ink3)}
.ts-car-demo__tag{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px;border-radius:99px;font:600 11px/1 var(--ts-font-mono);letter-spacing:.1em;
  color:var(--ts-accent-ink);background:var(--ts-accent)}
.ts-car-demo__tag[data-read]{color:var(--ts-ink2);background:color-mix(in srgb,var(--ts-ink) 8%,transparent)}
.ts-car-demo__h{margin:0;font-size:21px;line-height:1.15;font-weight:640;letter-spacing:-0.025em}
.ts-car-demo__p{margin:0;font-size:15px;line-height:1.55;color:var(--ts-ink2);max-width:46ch;letter-spacing:-0.01em}
.ts-car-demo__more{justify-self:start;display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-top:2px;font-size:14px;font-weight:600;color:var(--ts-ink);
  text-decoration:none;border-radius:var(--ts-radius-sm)}
.ts-car-demo__more span{text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--ts-ink) 30%,transparent);text-underline-offset:4px}
.ts-car-demo__more:hover span{text-decoration-color:currentColor}
@container ts-car-card (min-width:560px){
  .ts-car-demo__in{grid-template-columns:minmax(0,.9fr) minmax(0,1fr)}
  .ts-car-demo__art{height:auto;min-height:300px;border-bottom:0;border-inline-end:1px solid var(--ts-line)}
  .ts-car-demo__body{align-content:center;padding:32px 36px}
  .ts-car-demo__h{font-size:26px}
}
@container ts-car-demo (max-width:560px){.ts-car-demo__all{width:44px;justify-content:center}.ts-car-demo__all span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}
.ts-car-scene{position:absolute;inset:0;display:grid;place-items:center}
.ts-car-scene__win{position:relative;width:min(70%,300px);border-radius:var(--ts-radius-md);background:var(--ts-surface);box-shadow:0 0 0 1px var(--ts-line),0 18px 36px -22px color-mix(in srgb,var(--ts-black) 45%,transparent);padding:12px;display:grid;gap:8px}
.ts-car-scene__bar{display:flex;gap:4px}
.ts-car-scene__bar i{width:6px;height:6px;border-radius:99px;background:color-mix(in srgb,var(--ts-ink) 16%,transparent)}
.ts-car-scene__ln{height:6px;border-radius:99px;background:color-mix(in srgb,var(--ts-ink) 12%,transparent)}
.ts-car-scene__ln[data-strong]{background:color-mix(in srgb,var(--ts-ink) 30%,transparent)}
.ts-car-scene__cols{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.ts-car-scene__col{display:grid;gap:5px;align-content:start;padding:6px;border-radius:8px;background:color-mix(in srgb,var(--ts-ink) 5%,transparent)}
.ts-car-scene__chip{height:18px;border-radius:5px;background:var(--ts-surface);box-shadow:0 0 0 1px var(--ts-line)}
.ts-car-scene__chip[data-on]{background:color-mix(in srgb,var(--ts-accent) 22%,var(--ts-surface));box-shadow:0 0 0 1px color-mix(in srgb,var(--ts-accent) 50%,transparent)}
.ts-car-scene__badge{position:absolute;display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--ts-accent);color:var(--ts-accent-ink);
  box-shadow:0 10px 22px -12px color-mix(in srgb,var(--ts-black) 60%,transparent)}
.ts-car-scene__who{display:flex}
.ts-car-scene__who i{width:20px;height:20px;border-radius:99px;margin-inline-start:-6px;box-shadow:0 0 0 2px var(--ts-surface);background:color-mix(in srgb,var(--ts-ink) 22%,var(--ts-surface))}
.ts-car-scene__who i:first-child{margin:0;background:color-mix(in srgb,var(--ts-accent) 55%,var(--ts-surface))}
.ts-car-scene__cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.ts-car-scene__cal i{aspect-ratio:1;border-radius:4px;background:color-mix(in srgb,var(--ts-ink) 6%,transparent)}
.ts-car-scene__cal i[data-on]{background:var(--ts-accent)}
.ts-car-scene__cal i[data-soft]{background:color-mix(in srgb,var(--ts-accent) 30%,transparent)}
.ts-car-scene__row{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;background:color-mix(in srgb,var(--ts-ink) 4%,transparent)}
.ts-car-scene__tick{display:grid;place-items:center;width:18px;height:18px;border-radius:99px;flex:none;background:var(--ts-success);color:var(--ts-bg)}
.ts-car-scene__tick[data-wait]{background:transparent;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ts-ink) 30%,transparent)}
.ts-car-scene__bars{display:flex;align-items:flex-end;gap:6px;height:64px;padding-top:4px}
.ts-car-scene__bars i{flex:1;border-radius:4px 4px 0 0;background:color-mix(in srgb,var(--ts-ink) 14%,transparent)}
.ts-car-scene__bars i[data-on]{background:var(--ts-accent)}
`;
registerStyles("ts-car", CSS);

/* ---------------------------------------------------------------------------------------------------------------
   Carousel
   --------------------------------------------------------------------------------------------------------------- */
export const Carousel = forwardRef(function Carousel({
  children,
  index,
  defaultIndex = 0,
  onIndexChange,
  perView = 1,
  gap,
  align = "start",
  loop = false,
  maxFlick = 3,
  arrows = true,
  dots = true,
  autoplay = false,
  draggable = true,
  spring = "settle",
  label = "",
  labels,
  disabled = false,
  demo = false,
  as: Tag = "section",
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-car", CSS);
  const own = { index, defaultIndex, onIndexChange, perView, gap, align, loop, maxFlick, arrows, dots, autoplay, draggable, spring, label, labels, disabled, Tag, forceState, className, style, rest, fref: ref };
  return <>{sheetTag}{demo && children == null ? <Demo {...own} /> : <Core {...own}>{children}</Core>}</>;
});

function Core({ children, index, defaultIndex, onIndexChange, perView, gap, align, loop, maxFlick, arrows, dots, autoplay, draggable, spring, label, labels, disabled, Tag, forceState, className, style, rest, fref }) {
  const reduce = !!useReducedMotion();
  const say = usePhrases("carousel", WORDS, labels);
  const ofN = (key, i) => say(key, { index: i, count: n }, i, n);
  const hintId = useId() + "-hint";
  const slides = Children.toArray(children);
  const n = slides.length;
  const off = disabled || forceState === "disabled";
  const posed = forceState === "active";
  const auto = perView === "auto";
  const per = auto ? 1 : Math.max(0.1, Number(perView) || 1);
  const centre = align === "center";
  const controlled = index !== undefined && index !== null;
  const clampI = (i) => Math.max(0, Math.min(Math.max(0, n - 1), Math.round(Number(i) || 0)));
  const first = posed ? 0 : clampI(controlled ? index : defaultIndex);

  // what React draws: the landing slide, the slides wholly in view there, and the shape of the row
  const [cur, setCur] = useState(first);
  const [vis, setVis] = useState(() => estimate(first, n, per, auto, centre));
  const [geo, setGeo] = useState(() => ({ loop: false, pages: estimatePages(n, per, auto, centre, loop) }));
  const [said, setSaid] = useState("");
  const [stopped, setStopped] = useState(false);
  const [waits, setWaits] = useState({ hover: false, focus: false, finger: false, hidden: false, away: false });
  const [cycle, setCycle] = useState(0);

  const root = useRef(null), view = useRef(null), track = useRef(null), eng = useRef(null);
  const g = useRef({ items: [], V: 0, period: 0, loopOn: false, rtl: false, points: [0] });
  const reported = useRef(first);
  const landed = useRef(first);

  const playOn = !!autoplay && Number(autoplay) > 0 && !reduce && !off && !posed && n > 1;
  const playing = playOn && !stopped;
  const paused = Object.values(waits).some(Boolean);

  const live = useRef({});
  live.current = { index, controlled, onIndexChange, align, loop, maxFlick, spring, reduce, off, posed, canDrag: draggable && !off && !posed && n > 1, playing, n, say, clampI };

  const setRoot = (el) => {
    root.current = el;
    if (el) {
      define(el, "next", () => move("step", 1, "api"));
      define(el, "prev", () => move("step", -1, "api"));
      define(el, "goTo", (i) => move("to", i, "api"));
    }
    if (typeof fref === "function") fref(el);
    else if (fref) fref.current = el;
  };

  /* ---- drawing the row: one transform for the row, or one per slide in a loop ---- */
  const paint = (pos) => {
    const G = g.current, s = G.rtl ? -1 : 1, t = track.current;
    if (!t) return;
    if (!G.loopOn) { t.style.transform = `translate3d(${(-pos * s).toFixed(2)}px,0,0)`; return; }
    const els = t.children;
    for (let i = 0; i < G.items.length; i++) {
      const it = G.items[i], el = els[i];
      if (!el) continue;
      el.style.transform = `translate3d(${(placed(it, pos, G) - it.o) * s}px,0,0)`;
    }
  };
  const motionOn = (on) => {
    const t = track.current;
    if (!t) return;
    const w = on ? "transform" : "";
    if (g.current.loopOn) for (const el of t.children) el.style.willChange = w;
    else t.style.willChange = w;
  };
  // the slides wholly in view with the row at `pos`
  const visibleAt = (pos) => {
    const G = g.current, out = [];
    let best = -1, most = -1;
    G.items.forEach((it, i) => {
      const x = G.loopOn ? placed(it, pos, G) : it.o - pos;
      if (x >= -1 && x + it.w <= G.V + 1) out.push(i);
      const seen = Math.min(G.V, x + it.w) - Math.max(0, x);
      if (seen > most) { most = seen; best = i; }
    });
    return out.length ? out : best >= 0 ? [best] : [];
  };

  /* ---- the landing is decided: everything that tells the reader changes now ---- */
  const onTarget = (i, pos, reason) => {
    const c = live.current;
    const j = Math.max(0, Math.min(c.n - 1, i));
    landed.current = j;
    const v = visibleAt(pos);
    // focus in a slide that will not be in view: bring it to the region before that slide goes inert
    const a = typeof document !== "undefined" ? document.activeElement : null, t = track.current;
    if (a && t && t.contains(a)) {
      const k = [...t.children].findIndex((el) => el.contains(a));
      if (k >= 0 && !v.includes(k)) root.current?.focus({ preventScroll: true });
    }
    setCur(j);
    setVis((p) => (p.join() === v.join() ? p : v));
    if (READER.has(reason)) {
      if (c.playing) setStopped(true);
      setSaid(c.say("announce", { index: j + 1, count: c.n }, j + 1, c.n));
    }
    if (c.reduce && reason !== "init" && reason !== "resize" && view.current?.animate) {
      view.current.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    if (reason === "init" || reason === "prop" || reason === "resize") { reported.current = j; return; }
    if (j !== reported.current) { reported.current = j; c.onIndexChange?.(j, reason); }
    // controlled: one frame later, a landing the caller did not take goes back to theirs
    if (c.controlled && typeof requestAnimationFrame !== "undefined") {
      requestAnimationFrame(() => {
        const now = live.current, want = now.clampI(now.index);
        if (now.controlled && eng.current && eng.current.index !== want) eng.current.to(want, { reason: "prop", instant: now.reduce });
      });
    }
  };

  const move = (kind, arg, reason) => {
    const e = eng.current, c = live.current;
    if (!e || c.off || c.posed || e.held) return;
    if (kind === "step") {
      const G = g.current, last = G.points.length - 1;
      // without a loop, autoplay at the last slide goes back to the first
      if (reason === "autoplay" && !G.loopOn && e.index >= last) e.to(0, { reason, instant: c.reduce });
      else e.step(arg, { reason, instant: c.reduce });
    } else e.to(live.current.clampI(arg), { reason, instant: c.reduce });
  };

  /* ---- measuring: positions in. One observer; nothing measured per frame ---- */
  const measure = (reason = "resize") => {
    const r = root.current, t = track.current, e = eng.current;
    if (!r || !t || !e) return;
    const els = [...t.children];
    if (!els.length) return;
    const c = live.current;
    // printing stacks the slides: that is not a row to measure, and the place must survive it
    if (getComputedStyle(t).flexDirection === "column") return;
    const rtl = getComputedStyle(r).direction === "rtl";
    const V = t.clientWidth;
    const gapPx = parseFloat(getComputedStyle(t).columnGap) || 0;
    const items = els.map((el) => { const l = el.offsetLeft, w = el.offsetWidth; return { o: rtl ? V - l - w : l, w }; });
    const o0 = items[0].o;
    for (const it of items) it.o -= o0;
    const end = Math.max(...items.map((it) => it.o + it.w)), widest = Math.max(...items.map((it) => it.w));
    const period = end + gapPx;
    const loopOn = !!c.loop && els.length > 1 && period >= V + widest + 1;
    const raw = items.map((it) => (c.align === "center" ? it.o + it.w / 2 - V / 2 : it.o));
    let points;
    if (loopOn || c.align === "center") points = raw;
    else {
      const max = Math.max(0, end - V);
      points = [];
      for (const x of raw) { const p = Math.min(x, max); if (points.length && p <= points[points.length - 1] + 0.5) break; points.push(p); }
    }
    const wasLoop = g.current.loopOn;
    g.current = { items, V, period, loopOn, rtl, points };
    if (wasLoop !== loopOn) {
      if (loopOn) t.style.transform = "none";
      else for (const el of els) el.style.transform = "";
      const moving = e.moving;
      motionOn(false);
      if (moving) motionOn(true);
    }
    e.set({ points, period: loopOn ? period : 0, bounds: loopOn ? null : [points[0], points[points.length - 1]], band: Math.min(160, V * 0.22), maxFlick: c.maxFlick, spring: c.spring });
    setGeo((p) => (p.loop === loopOn && p.pages === points.length && p.rtl === rtl ? p : { loop: loopOn, pages: points.length, rtl }));
    if (reason === "init") e.to(landed.current, { reason: "init", instant: true });
    const j = Math.min(e.index, points.length - 1);
    if (reason !== "init" && j !== landed.current) onTarget(j, e.landing, "resize");
    else { const v = visibleAt(e.landing); setVis((p) => (p.join() === v.join() ? p : v)); }
    if (!c.posed) paint(e.position);
  };

  // the engine, the observer and the gestures: once
  useIsoLayoutEffect(() => {
    const e = createTrack({
      glide: GLIDE, flick: FLICK, maxSpeed: MAX_SPEED, maxFlick: live.current.maxFlick, spring: live.current.spring,
      onFrame: (pos) => paint(pos),
      onTarget: (i, pos, reason) => onTarget(i, pos, reason),
      onMotion: (on) => motionOn(on),
    });
    eng.current = e;
    measure("init");
    const v = view.current, t = track.current;
    let ro = null;
    if (typeof ResizeObserver !== "undefined" && v && t) {
      let seen = false;
      ro = new ResizeObserver(() => { if (seen) measure("resize"); seen = true; });
      ro.observe(v);
      for (const el of t.children) ro.observe(el);
    }
    const sign = () => (g.current.rtl ? 1 : -1);
    const unDrag = bindDrag(v, {
      axis: "x", slop: 6, ignore: "[data-carousel-ignore]",
      enabled: () => live.current.canDrag,
      // a press on a moving row catches it
      onPress: () => { if (e.moving && !e.held) { e.grab(); root.current && (root.current.dataset.drag = ""); return true; } return false; },
      onStart: () => { if (!e.held) e.grab(); if (root.current) root.current.dataset.drag = ""; },
      onMove: ({ dx }) => e.drag(sign() * dx),
      onEnd: ({ vx }) => { if (root.current) delete root.current.dataset.drag; e.release(sign() * vx, "drag", { instant: live.current.reduce }); },
    });
    const unWheel = bindWheel(v, {
      enabled: () => live.current.canDrag,
      canTake: (dx) => {
        if (e.held) return false;
        const G = g.current;
        if (G.loopOn || e.moving) return true;
        const d = G.rtl ? -dx : dx;
        // at an end, a push further out is left to whatever scrolls around the carousel
        return !((d > 0 && e.index >= G.points.length - 1) || (d < 0 && e.index <= 0));
      },
      onStart: () => e.grab(),
      onMove: (total) => e.drag(g.current.rtl ? -total : total),
      onEnd: (vel, total) => {
        let v2 = g.current.rtl ? -vel : vel;
        const t2 = g.current.rtl ? -total : total;
        if (Math.abs(v2) < FLICK && Math.abs(t2) > 24) v2 = Math.sign(t2) * FLICK;
        e.release(v2, "wheel", { instant: live.current.reduce });
      },
    });
    return () => { ro?.disconnect(); unDrag(); unWheel(); e.destroy(); eng.current = null; };
  }, []);

  // the shape of the row changed: measure again (the observer sees sizes, not these)
  useIsoLayoutEffect(() => { if (eng.current) measure("resize"); }, [n, per, auto, align, loop, gap, maxFlick, spring]);

  // a new `index` from the caller: go there, quietly
  useEffect(() => {
    if (!controlled || !eng.current || posed) return;
    const want = clampI(index);
    if (eng.current.index !== want || landed.current !== want) eng.current.to(want, { reason: "prop", instant: reduce });
  }, [index, controlled, n]);

  // the "active" pose: held mid-drag between the first two slides; and stopping when disabled
  useIsoLayoutEffect(() => {
    const e = eng.current, r = root.current;
    if (!e || !r) return;
    if (posed) {
      const G = g.current;
      const a = e.pointAt(0), b = G.points.length > 1 ? e.pointAt(1) : a + G.V * 0.4;
      paint(a + (b - a) * 0.42);
      r.dataset.drag = "";
      return () => { delete r.dataset.drag; paint(e.position); };
    }
    if (off && e.moving && !e.held) e.to(e.index, { reason: "prop", instant: true });
  }, [posed, off]);

  /* ---- autoplay's waits ---- */
  const wait = (k, on) => setWaits((w) => (w[k] === on ? w : { ...w, [k]: on }));
  useEffect(() => {
    if (!playOn) return;
    const r = root.current;
    const vis2 = () => wait("hidden", document.visibilityState === "hidden");
    vis2();
    document.addEventListener("visibilitychange", vis2);
    let io = null;
    if (typeof IntersectionObserver !== "undefined" && r) { io = new IntersectionObserver(([en]) => wait("away", !en.isIntersecting)); io.observe(r); }
    return () => { document.removeEventListener("visibilitychange", vis2); io?.disconnect(); };
  }, [playOn]);
  const fingerDown = (e) => {
    if (!playOn || e.pointerType !== "touch") return;
    wait("finger", true);
    const upx = () => { wait("finger", false); window.removeEventListener("pointerup", upx, true); window.removeEventListener("pointercancel", upx, true); };
    window.addEventListener("pointerup", upx, true);
    window.addEventListener("pointercancel", upx, true);
  };

  /* ---- keys ---- */
  const onKeyDown = (e) => {
    rest.onKeyDown?.(e);
    if (e.defaultPrevented || off || posed || n < 2 || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t !== root.current && t.closest?.(OWN_KEYS)) return;
    const rtl = g.current.rtl, page = Math.max(1, vis.length);
    const k = e.key;
    if (k === "ArrowRight") move("step", rtl ? -1 : 1, "key");
    else if (k === "ArrowLeft") move("step", rtl ? 1 : -1, "key");
    else if (k === "Home") move("to", 0, "key");
    else if (k === "End") move("to", n - 1, "key");
    else if (k === "PageDown") move("step", page, "key");
    else if (k === "PageUp") move("step", -page, "key");
    else return;
    e.preventDefault();
  };

  // a press on a peeking (inert) slide lands on the row itself: bring that slide in
  const onViewClick = (e) => {
    if (off || posed || !track.current) return;
    const t = e.target;
    if (t !== track.current && t !== view.current) return;
    const els = [...track.current.children];
    const k = els.findIndex((el) => { const q = el.getBoundingClientRect(); return e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom; });
    if (k >= 0 && !vis.includes(k)) move("to", k, "press");
  };

  const pages = Math.max(1, Math.min(geo.pages, n));
  const atStart = !geo.loop && cur <= 0;
  const atEnd = !geo.loop && cur >= pages - 1;
  const visSet = new Set(vis);
  const fill = playing
    ? { animationName: "ts-car-fill", animationDuration: `${Number(autoplay)}ms`, animationTimingFunction: "linear", animationFillMode: "forwards", animationPlayState: paused ? "paused" : "running" }
    : null;
  const show = n > 1 && pages > 1;
  const { onKeyDown: _k, onPointerEnter, onPointerLeave, onFocus, onBlur, onPointerDown, ...attrs } = rest;
  const two = (x) => String(x).padStart(2, "0");

  if (!n) return <Tag ref={setRoot} className={"ts-car" + (className ? " " + className : "")} style={style} role="region" aria-label={label || say("name")} {...attrs} />;

  return (
    <Tag
      ref={setRoot}
      className={"ts-car" + (className ? " " + className : "")}
      style={{ ...(auto ? null : { "--car-per": `var(--ts-carousel-per, ${per})` }), ...(gap != null ? { "--car-gap": `var(--ts-carousel-gap, ${gap}px)` } : null), ...(first && !auto ? { "--car-i": first } : null), ...style }}
      role="region"
      aria-roledescription={say("carousel")}
      aria-label={label || say("name")}
      aria-describedby={hintId}
      aria-disabled={off || undefined}
      tabIndex={off ? -1 : 0}
      data-align={centre ? "center" : undefined}
      data-auto={auto || undefined}
      data-grab={live.current.canDrag || undefined}
      data-focus={forceState === "focus" || undefined}
      data-playing={(playing && !paused) || undefined}
      data-loop={geo.loop || undefined}
      {...attrs}
      data-disabled={flag(off)}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => { onPointerDown?.(e); fingerDown(e); }}
      onPointerEnter={(e) => { onPointerEnter?.(e); if (e.pointerType === "mouse") wait("hover", true); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); wait("hover", false); }}
      onFocus={(e) => { onFocus?.(e); if (playOn) wait("focus", !!e.target.matches?.(":focus-visible")); }}
      onBlur={(e) => { onBlur?.(e); if (!e.currentTarget.contains(e.relatedTarget)) wait("focus", false); }}
    >
      <span id={hintId} className="ts-sr">{say("hint")}</span>
      <div ref={view} className="ts-car__view" onClick={onViewClick}>
        <div ref={track} className="ts-car__track">
          {slides.map((child, i) => (
            <div key={child?.key ?? i} className="ts-car__slide" role="group" aria-roledescription={say("slide")} aria-label={ofN("slideOf", i + 1)}
              data-current={i === cur || undefined} {...inertAttr(!visSet.has(i))}>
              {child}
            </div>
          ))}
        </div>
      </div>
      {show && (arrows || dots || playOn) && (
        <div className="ts-car__bar">
          {playOn && (
            <Button className="ts-car__btn" variant="ghost" size="sm" shape="pill" label="" aria-label={stopped ? say("play") : say("pause")} disabled={off}
              onClick={() => { setStopped((s) => !s); setCycle((x) => x + 1); }}>
              <Icon name={stopped ? "play" : "pause"} size={16} />
            </Button>
          )}
          {dots ? (
            <div className="ts-car__dots" role="group" aria-label={say("dots")}>
              {Array.from({ length: pages }, (_, i) => (
                <button key={i} type="button" className="ts-car__dot" aria-label={ofN("goTo", i + 1)} aria-current={i === cur ? "true" : undefined} disabled={off}
                  onClick={() => move("to", i, "dot")}>
                  <i>{i === cur && playing ? <b key={`${cur}-${cycle}`} style={fill} onAnimationEnd={() => move("step", 1, "autoplay")} /> : null}</i>
                </button>
              ))}
            </div>
          ) : <span className="ts-car__dots" />}
          <span className="ts-car__count" aria-hidden="true">{two(cur + 1)} / {two(pages)}</span>
          {arrows && (
            <div className="ts-car__arrows">
              <Button className="ts-car__btn" variant="secondary" size="sm" shape="pill" label="" aria-label={say("previous")} disabled={off || atStart}
                onClick={() => move("step", -1, "arrow")}>
                <Icon name="chevronLeft" size={18} />
              </Button>
              <Button className="ts-car__btn" variant="secondary" size="sm" shape="pill" label="" aria-label={say("next")} disabled={off || atEnd}
                onClick={() => move("step", 1, "arrow")}>
                <Icon name="chevronRight" size={18} />
              </Button>
            </div>
          )}
        </div>
      )}
      <p className="ts-sr" aria-live={playing ? "off" : "polite"} aria-atomic="true">{said}</p>
    </Tag>
  );
}

// where a slide sits in a loop: the turn of the row at which it can be seen (no clone, the same node moved)
function placed(it, pos, G) {
  const a = (G.V - G.period - it.w) / 2;
  return a + mod(it.o - pos - a, G.period);
}
const define = (el, k, v) => Object.defineProperty(el, k, { value: v, configurable: true, writable: true });
// before anything is measured (and on a server): which slides are wholly in view, and how many landings there are
function estimate(i, n, per, auto, centre) {
  if (!n) return [];
  const k = auto ? 1 : Math.max(1, Math.floor(per + 1e-6));
  const from = centre ? i - Math.floor((k - 1) / 2) : Math.min(i, Math.max(0, n - k));
  return Array.from({ length: k }, (_, j) => from + j).filter((x) => x >= 0 && x < n);
}
function estimatePages(n, per, auto, centre, loop) {
  if (auto || centre || loop) return n;
  return Math.max(1, Math.min(n, Math.ceil(n - per - 1e-6) + 1));
}

/* ---------------------------------------------------------------------------------------------------------------
   The demo: Northwind's "What's new" on the product home. Five release cards; each "Read more" marks it read.
   --------------------------------------------------------------------------------------------------------------- */
const RELEASES = [
  { id: "boards", when: "Nov 21", title: "Share one board, not the workspace", text: "Invite a client to a single board. They see what you share and nothing else, and you can take it back in one click.", scene: "boards" },
  { id: "calendar", when: "Nov 14", title: "Due dates in your own calendar", text: "Tasks with a date now appear in the calendar you already use, and move there when you move them here.", scene: "calendar" },
  { id: "drafts", when: "Nov 7", title: "Drafts that wait for the signal", text: "Write on the train. Comments and updates keep while you are offline and send themselves when you are back.", scene: "drafts" },
  { id: "approvals", when: "Oct 31", title: "Ask for a sign-off on the task", text: "The approver gets one clear button. You get a record of who said yes, and when, next to the work itself.", scene: "approvals" },
  { id: "digest", when: "Oct 24", title: "A Monday digest worth opening", text: "One email at the start of the week: what moved, what is stuck and what is due before Friday.", scene: "digest" },
];

function Scene({ kind }) {
  const lines = (k, strong) => Array.from({ length: k }, (_, i) => <span key={i} className="ts-car-scene__ln" data-strong={(strong && i === 0) || undefined} style={{ width: `${92 - i * 17}%` }} />);
  if (kind === "boards") return (
    <div className="ts-car-scene"><div className="ts-car-scene__win">
      <div className="ts-car-scene__bar"><i /><i /><i /></div>
      <div className="ts-car-scene__cols">
        {[3, 2, 3].map((k, c) => <div key={c} className="ts-car-scene__col">{Array.from({ length: k }, (_, i) => <span key={i} className="ts-car-scene__chip" data-on={(c === 1 && i === 0) || undefined} />)}</div>)}
      </div>
      <div className="ts-car-scene__who"><i /><i /><i /></div>
      <span className="ts-car-scene__badge" style={{ insetInlineEnd: -14, top: -14 }}><Icon name="users" size={20} /></span>
    </div></div>
  );
  if (kind === "calendar") return (
    <div className="ts-car-scene"><div className="ts-car-scene__win">
      <div className="ts-car-scene__bar"><i /><i /><i /></div>
      {lines(1, true)}
      <div className="ts-car-scene__cal">{Array.from({ length: 28 }, (_, i) => <i key={i} data-on={i === 10 || i === 18 || undefined} data-soft={i === 11 || i === 17 || undefined} />)}</div>
      <span className="ts-car-scene__badge" style={{ insetInlineEnd: -14, top: -14 }}><Icon name="calendar" size={20} /></span>
    </div></div>
  );
  if (kind === "drafts") return (
    <div className="ts-car-scene"><div className="ts-car-scene__win">
      <div className="ts-car-scene__bar"><i /><i /><i /></div>
      {lines(4, true)}
      <div className="ts-car-scene__row"><span className="ts-car-scene__tick" data-wait><Icon name="clock" size={12} /></span>{lines(1)}</div>
      <span className="ts-car-scene__badge" style={{ insetInlineEnd: -14, bottom: -14 }}><Icon name="refresh" size={20} /></span>
    </div></div>
  );
  if (kind === "approvals") return (
    <div className="ts-car-scene"><div className="ts-car-scene__win">
      <div className="ts-car-scene__bar"><i /><i /><i /></div>
      {[0, 1, 2].map((r) => (
        <div key={r} className="ts-car-scene__row">
          <span className="ts-car-scene__tick" data-wait={r === 2 || undefined}>{r < 2 ? <Icon name="check" size={12} stroke={2.6} /> : null}</span>
          {lines(1, r === 0)}
        </div>
      ))}
      <span className="ts-car-scene__badge" style={{ insetInlineEnd: -14, top: -14 }}><Icon name="flag" size={20} /></span>
    </div></div>
  );
  return (
    <div className="ts-car-scene"><div className="ts-car-scene__win">
      <div className="ts-car-scene__bar"><i /><i /><i /></div>
      {lines(1, true)}
      <div className="ts-car-scene__bars">{[38, 62, 48, 84, 56, 70, 44].map((h, i) => <i key={i} data-on={i === 3 || undefined} style={{ height: `${h}%` }} />)}</div>
      <span className="ts-car-scene__badge" style={{ insetInlineEnd: -14, top: -14 }}><Icon name="mail" size={20} /></span>
    </div></div>
  );
}

function Demo({ perView, label, forceState, className, style, rest, fref, Tag, ...props }) {
  const box = useRef(null);
  const [wide, setWide] = useState(true);
  const [read, setRead] = useState(() => new Set());
  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const look = () => setWide(el.offsetWidth >= 640);
    look();
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the gallery's default (1) shows the demo's own arrangement: one and a bit on a wide screen, one on a phone
  const pv = perView === 1 ? (wide ? 1.2 : 1) : perView;
  return (
    <div ref={box} className="ts-car-demo">
      <div className="ts-car-demo__head">
        <div>
          <span className="ts-car-demo__brand"><i className="ts-car-demo__mark" aria-hidden />Northwind</span>
          <h2 className="ts-car-demo__title">What's new</h2>
        </div>
        <a className="ts-car-demo__all" href="https://northwind.example/changelog" onClick={(e) => e.preventDefault()}>
          <span>All releases</span><Icon name="arrowRight" size={16} />
        </a>
      </div>
      <Carousel ref={fref} as={Tag} className={className} style={style} {...rest} {...props} perView={pv} label={label || "What's new at Northwind"} forceState={forceState}>
        {RELEASES.map((r) => {
          const done = read.has(r.id);
          return (
            <article key={r.id} className="ts-car-demo__card" data-read={done || undefined}>
              <div className="ts-car-demo__in">
                <div className="ts-car-demo__art" aria-hidden="true"><Scene kind={r.scene} /></div>
                <div className="ts-car-demo__body">
                  <span className="ts-car-demo__meta">
                    <span className="ts-car-demo__tag" data-read={done || undefined}>{done ? <><Icon name="check" size={11} stroke={2.6} />Read</> : "New"}</span>
                    {r.when}
                  </span>
                  <h3 className="ts-car-demo__h">{r.title}</h3>
                  <p className="ts-car-demo__p">{r.text}</p>
                  <a className="ts-car-demo__more" href={`https://northwind.example/changelog/${r.id}`}
                    onClick={(e) => { e.preventDefault(); setRead((s) => new Set(s).add(r.id)); }}>
                    <span>Read more</span><Icon name="arrowRight" size={16} />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </Carousel>
    </div>
  );
}
