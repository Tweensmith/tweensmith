"use client";
import { forwardRef, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, animate, useMotionValue, useSpring } from "motion/react";
import { registerStyles, useStyles, useLocale, useReducedMotion, flag, useDir, usePhrases, typeVar, useIsoLayoutEffect } from "../_shared/theme.jsx";
import { useFieldStyles, FieldLabel, FieldMessage } from "../_shared/field.jsx";
import { SPRINGS } from "../_shared/track.js";

// Every word the slider writes or gives a screen reader, read through usePhrases("slider", LABELS, labels): an app's
// `labels` first, then a Phrasebook on <Theme>, then this table.
const LABELS = {
  name: "Value",                 // the slider's accessible name when it has no `label` and no `aria-label`
  markValue: "{value}, {mark}",  // the value said on a labelled mark, when `formatValue` is not given ("50, Half")
};

// ── motion: the kit's named springs (track.js SPRINGS, from tokens.json), each taken by name in this one place ────
const springOf = (name) => { const [stiffness, damping] = SPRINGS[name] ?? SPRINGS.snappy; return { type: "spring", stiffness, damping }; };
const MOTION = { lean: "settle", lift: "snappy" };   // the thumb's travel takes the `spring` prop
const LEAN_MAX = 6;          // degrees: the most the tag leans
const LEAN_PER = 6 / 1500;   // degrees per px/s of travel: the most at 1500px/s
const LEAN_STILL = 70;       // ms with no travel before the tag stands up again
const GROW = 1.15;           // the thumb while held

/* Promised variables (the slider's listed ones) are read here with their default as the fallback, never declared: where the
   default changes by size or state it sits in a private variable (--sl-…) set there, which the properties read. */
const CSS = `
.ts-slider{--sl-th:var(--ts-slider-track-thickness,4px);--sl-knob:var(--ts-slider-thumb-size,22px);--sl-area:28px;--sl-hit:max(44px,var(--sl-knob));
  --sl-bw:var(--ts-slider-thumb-border,2px);--sl-line:var(--ts-slider-thumb-line,var(--ts-accent));--sl-value:var(--ts-slider-value-fill,var(--ts-accent));
  --sl-mark:var(--ts-slider-mark-fill,color-mix(in srgb,var(--ts-ink) 50%,transparent));--sl-half:calc(var(--sl-knob) / 2);
  box-sizing:border-box;display:flex;flex-direction:column;gap:6px;width:100%;max-width:420px;font-family:var(--ts-font);color:var(--ts-ink);
  --sl-rail:color-mix(in srgb,var(--ts-ink) 48%,transparent)}
/* the bare rail at 3:1 or more against the page, as Switch's off track: a little less ink in dark mode reaches it */
@supports (color:light-dark(red,red)){.ts-slider{--sl-rail:light-dark(color-mix(in srgb,var(--ts-ink) 48%,transparent),color-mix(in srgb,var(--ts-ink) 40%,transparent))}}
.ts-slider[data-size=sm]{--sl-th:var(--ts-slider-track-thickness,3px);--sl-knob:var(--ts-slider-thumb-size,18px);--sl-area:24px}
.ts-slider[data-size=lg]{--sl-th:var(--ts-slider-track-thickness,6px);--sl-knob:var(--ts-slider-thumb-size,26px);--sl-area:32px}
.ts-slider[data-invalid]{--sl-line:var(--ts-slider-thumb-line,var(--ts-danger));--sl-value:var(--ts-slider-value-fill,var(--ts-danger))}
.ts-slider__head{display:flex;align-items:baseline;gap:12px;min-width:0}
.ts-slider__out{margin-inline-start:auto;display:grid;font-family:var(--ts-font-mono);font-size:${typeVar("small", "size")};line-height:${typeVar("small", "leading")};
  font-variant-numeric:tabular-nums;color:var(--ts-ink);white-space:nowrap}
.ts-slider__out > span,.ts-slider__tag > span{grid-area:1/1}
.ts-slider__out > span{text-align:end}
.ts-slider__sizer{visibility:hidden}
.ts-slider__body{position:relative;display:flex;flex-direction:column}
.ts-slider__track{position:relative;height:var(--sl-area);cursor:pointer;touch-action:pan-y pinch-zoom;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.ts-slider__rail{position:absolute;inset-inline:0;top:50%;height:var(--sl-th);margin-top:calc(var(--sl-th) / -2);overflow:hidden;
  border-radius:var(--ts-slider-radius,99px);background:var(--ts-slider-track-fill,var(--sl-rail))}
.ts-slider__fill{position:absolute;inset-block:0;inset-inline:var(--sl-half);background:var(--sl-value);transform-origin:left center}
.ts-slider__fill:dir(rtl){transform-origin:right center}
.ts-slider__cap{position:absolute;inset-block:0;width:calc(var(--sl-half) + 1px);background:var(--sl-value)}
.ts-slider__cap[data-end=start]{inset-inline-start:0}
.ts-slider__cap[data-end=end]{inset-inline-end:0}
.ts-slider__ticks{position:absolute;inset-inline:var(--sl-half);top:calc(50% + var(--sl-th) / 2 + 4px);height:var(--ts-slider-mark-size,6px);pointer-events:none}
.ts-slider__tick{position:absolute;top:0;inset-inline-start:var(--sl-at);width:2px;height:100%;margin-inline-start:-1px;border-radius:1px;background:var(--sl-mark);transition:background-color .15s}
.ts-slider__tick[data-lit]{background:var(--sl-value)}
.ts-slider__lane{position:absolute;inset-inline:var(--sl-half);top:50%;height:0;pointer-events:none}
.ts-slider__mover{position:absolute;inset:0}
.ts-slider__thumb{position:absolute;top:0;inset-inline-start:0;width:var(--sl-hit);height:var(--sl-hit);margin-top:calc(var(--sl-hit) / -2);margin-inline-start:calc(var(--sl-hit) / -2);
  display:grid;place-items:center;border-radius:99px;outline:none;cursor:grab;pointer-events:auto;-webkit-tap-highlight-color:transparent}
.ts-slider[data-dragging] .ts-slider__thumb,.ts-slider[data-dragging] .ts-slider__track{cursor:grabbing}
.ts-slider__knob{display:block;width:var(--sl-knob);height:var(--sl-knob);border-radius:var(--ts-slider-thumb-radius,99px);background:var(--ts-slider-thumb-fill,var(--ts-surface));
  box-shadow:0 0 0 var(--sl-bw) var(--sl-line),0 4px 10px color-mix(in srgb,var(--ts-bg) 50%,transparent);transition:box-shadow .15s}
/* a press gives the thumb focus from script, which a browser may count as visible focus: [data-pointer] marks that */
.ts-slider__thumb:focus-visible:not([data-pointer]) .ts-slider__knob,.ts-slider__thumb[data-force=focus] .ts-slider__knob{box-shadow:0 0 0 var(--sl-bw) var(--sl-line),0 0 0 7px color-mix(in srgb,var(--ts-focus) 25%,transparent)}
.ts-slider__tag{position:absolute;left:50%;bottom:calc(50% + var(--sl-knob) / 2 + 8px);translate:-50% 0;transform-origin:50% 100%;display:grid;justify-items:center;
  padding:4px 8px;border-radius:var(--ts-radius-sm);background:var(--ts-slider-tag-fill,var(--ts-ink));color:var(--ts-slider-tag-ink,var(--ts-bg));
  font-family:var(--ts-font-mono);font-size:${typeVar("caption", "size")};line-height:16px;font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none}
.ts-slider__marks{position:relative;height:24px;margin-inline:var(--sl-half)}
.ts-slider__mark{all:unset;box-sizing:border-box;position:absolute;top:0;inset-inline-start:var(--sl-at);translate:-50% 0;display:grid;place-items:center;height:24px;padding:0 4px;
  font-size:${typeVar("caption", "size")};line-height:16px;color:var(--ts-ink2);white-space:nowrap;cursor:pointer;border-radius:var(--ts-radius-sm);-webkit-tap-highlight-color:transparent}
.ts-slider__mark:dir(rtl){translate:50% 0}
.ts-slider__mark[data-edge=start]{translate:none;margin-inline-start:calc(var(--sl-half) * -1 - 4px);justify-items:start}
.ts-slider__mark[data-edge=end]{translate:none;inset-inline-start:auto;inset-inline-end:calc(var(--sl-half) * -1 - 4px);justify-items:end}
.ts-slider__mark:hover{color:var(--ts-ink)}
.ts-slider__mark[data-on]{color:var(--ts-ink);font-weight:600}
.ts-slider[data-disabled]{opacity:.5}
.ts-slider[data-disabled] .ts-slider__track,.ts-slider[data-disabled] .ts-slider__marks{pointer-events:none;cursor:default}
.ts-slider[data-disabled] .ts-slider__thumb{cursor:default}
.ts-slider[data-readonly] .ts-slider__track,.ts-slider[data-readonly] .ts-slider__thumb,.ts-slider[data-readonly] .ts-slider__mark{cursor:default}
.ts-slider[data-readonly] .ts-slider__mark:hover{color:var(--ts-ink2)}
/* vertical: min at the bottom; the marks sit on the end side of the line, the tag on the start side */
.ts-slider[data-orientation=vertical]{width:max-content;max-width:none;height:100%}
.ts-slider[data-orientation=vertical] .ts-slider__body{flex:1 1 160px;min-height:120px;flex-direction:row}
.ts-slider[data-orientation=vertical][data-length] .ts-slider__body{flex:0 0 var(--sl-length)}
.ts-slider[data-orientation=vertical] .ts-slider__track{height:auto;width:var(--sl-area);touch-action:pan-x pinch-zoom}
.ts-slider[data-orientation=vertical] .ts-slider__rail{inset-inline:auto;inset-inline-start:50%;top:0;bottom:0;height:auto;width:var(--sl-th);margin-top:0;margin-inline-start:calc(var(--sl-th) / -2)}
.ts-slider[data-orientation=vertical] .ts-slider__fill{inset-inline:0;inset-block:var(--sl-half);transform-origin:center bottom}
.ts-slider[data-orientation=vertical] .ts-slider__cap{inset-inline:0;width:auto;height:calc(var(--sl-half) + 1px)}
.ts-slider[data-orientation=vertical] .ts-slider__cap[data-end=start]{top:auto;bottom:0}
.ts-slider[data-orientation=vertical] .ts-slider__cap[data-end=end]{top:0;bottom:auto}
.ts-slider[data-orientation=vertical] .ts-slider__ticks{inset-inline:auto;inset-inline-start:calc(50% + var(--sl-th) / 2 + 4px);inset-block:var(--sl-half);top:var(--sl-half);height:auto;width:var(--ts-slider-mark-size,6px)}
.ts-slider[data-orientation=vertical] .ts-slider__tick{top:auto;bottom:var(--sl-at);inset-inline-start:0;width:100%;height:2px;margin:0 0 -1px}
.ts-slider[data-orientation=vertical] .ts-slider__lane{inset-inline:auto;inset-inline-start:50%;inset-block:var(--sl-half);top:var(--sl-half);width:0;height:auto}
.ts-slider[data-orientation=vertical] .ts-slider__thumb{top:auto;bottom:0;margin-top:0;margin-bottom:calc(var(--sl-hit) / -2)}
.ts-slider[data-orientation=vertical] .ts-slider__tag{left:auto;bottom:auto;top:50%;inset-inline-end:calc(50% + var(--sl-knob) / 2 + 8px);translate:0 -50%;transform-origin:100% 50%}
.ts-slider[data-orientation=vertical] .ts-slider__tag:dir(rtl){transform-origin:0 50%}
.ts-slider[data-orientation=vertical] .ts-slider__marks{height:auto;width:auto;min-width:24px;margin:var(--sl-half) 0;margin-inline-start:2px}
.ts-slider[data-orientation=vertical] .ts-slider__mark{top:auto;inset-inline-start:0;bottom:var(--sl-at);translate:0 50%;justify-items:start}
.ts-slider[data-orientation=vertical] .ts-slider__mark[data-edge]{translate:0 50%;margin:0;inset-inline-end:auto;inset-inline-start:0}
@media (max-width:640px),(pointer:coarse){
  .ts-slider[data-size]{--sl-knob:var(--ts-slider-thumb-size,28px);--sl-area:44px}
  .ts-slider[data-size=sm]{--sl-knob:var(--ts-slider-thumb-size,24px);--sl-area:44px}
  .ts-slider[data-size=lg]{--sl-knob:var(--ts-slider-thumb-size,32px);--sl-area:48px}
  .ts-slider__marks{height:44px}
  .ts-slider__mark{height:44px;min-width:44px;padding:2px 8px 0;align-items:start}
  .ts-slider__mark[data-edge=start]{margin-inline-start:calc(var(--sl-half) * -1 - 8px)}
  .ts-slider__mark[data-edge=end]{inset-inline-end:calc(var(--sl-half) * -1 - 8px)}
  .ts-slider[data-orientation=vertical] .ts-slider__mark{height:44px;padding-top:0;align-items:center}
  .ts-slider__tag{font-size:${typeVar("small", "size")};padding:5px 9px}
}
@media (prefers-reduced-motion:reduce){.ts-slider__tick,.ts-slider__knob{transition:none}}
.ts-slider-demo{box-sizing:border-box;display:flex;flex-direction:column;gap:10px;width:100%;max-width:440px;padding:22px 22px 14px;border-radius:var(--ts-radius-lg);
  background:var(--ts-surface);box-shadow:0 0 0 1px var(--ts-line);font-family:var(--ts-font);color:var(--ts-ink)}
.ts-slider-demo__head{margin-bottom:8px}
.ts-slider-demo__title{margin:0;font-size:${typeVar("h6", "size")};font-weight:${typeVar("h6", "weight")};letter-spacing:${typeVar("h6", "tracking")};line-height:${typeVar("h6", "leading")}}
.ts-slider-demo__sub{margin:4px 0 0;font-size:${typeVar("small", "size")};line-height:${typeVar("small", "leading")};color:var(--ts-ink2)}
.ts-slider-demo__preview{height:44px;display:flex;align-items:center;overflow:hidden;border-radius:var(--ts-radius-md);background:var(--ts-surface2);padding:0 14px}
.ts-slider-demo__sample{display:block;transform-origin:left center;font-size:${typeVar("lead", "size")};line-height:20px;white-space:nowrap}
.ts-slider-demo__sample:dir(rtl){transform-origin:right center}
.ts-slider-demo .ts-slider{max-width:none}
@media (max-width:640px){.ts-slider-demo{padding:18px 16px 10px;gap:4px}}
`;
registerStyles("ts-slider", CSS);

const clamp01 = (f) => (f < 0 ? 0 : f > 1 ? 1 : f);
// a value still loading (undefined, null, "", NaN) is not a number; a number passed as a string is read as the number
const num = (v) => (v == null || v === "" || typeof v === "boolean" || !Number.isFinite(Number(v)) ? null : Number(v));
const decimalsOf = (n) => { const s = String(n); const e = s.match(/e-(\d+)$/); if (e) return +e[1]; const i = s.indexOf("."); return i < 0 ? 0 : s.length - i - 1; };

/**
 * Slider — one thumb on a track for one value: a volume, a brightness, a zoom level, a balance around a middle.
 * The idea: the thumb is held, not teleported. A press on the track sends it there on the spring; a press that turns
 * into a drag takes it over without a jump; while held it grows a little and a value tag rises above it, leaning
 * against the direction of travel in proportion to speed and standing upright again when the hand stops.
 * Positions are a share of the lane between the thumb's two resting places, so at min and at max the thumb's edge
 * meets the track's end, at any thumb size, on a server too. Controlled (`value` + `onChange`) or not
 * (`defaultValue`); `onChangeEnd` once per drag or key press. The ref goes to the root.
 */
export const Slider = forwardRef(function Slider({
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  largeStep,
  origin,
  marks,
  snap = "step",
  tag = "hold",
  showValue = true,
  formatValue,
  label = "",
  hint = "",
  error,
  name,
  disabled = false,
  readOnly = false,
  size = "md",
  orientation = "horizontal",
  length,
  spring = "snappy",
  labels,
  demo = false,
  onChange,
  onChangeEnd,
  forceState,
  className,
  style,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  ...rest
}, ref) {
  if (demo) return <SliderDemo ref={ref} className={className} style={style} forceState={forceState} spring={spring} size={size} labels={labels} {...rest} />;
  return <SliderCore ref={ref} {...{ value, defaultValue, min, max, step, largeStep, origin, marks, snap, tag, showValue, formatValue, label, hint, error, name, disabled, readOnly, size, orientation, length, spring, labels, onChange, onChangeEnd, forceState, className, style, ariaLabel, ariaDescribedBy, rest }} />;
});

const SliderCore = forwardRef(function SliderCore({
  value, defaultValue, min: min0, max: max0, step: step0, largeStep, origin, marks, snap, tag, showValue, formatValue, label, hint, error, name,
  disabled, readOnly, size, orientation, length, spring, labels, onChange, onChangeEnd, forceState, className, style, ariaLabel, ariaDescribedBy, rest,
}, ref) {
  const sheetTag = useStyles("ts-slider", CSS);
  const sheetTag2 = useFieldStyles();
  const reduce = useReducedMotion();
  const say = usePhrases("slider", LABELS, labels);
  const loc = useLocale();
  const themeDir = useDir();
  const uid = useId();

  // ── the scale ──
  const lo = num(min0) ?? 0, hi0 = num(max0) ?? 100;
  const min = Math.min(lo, hi0), max = Math.max(lo, hi0);
  const span = max - min || 1;
  const any = step0 === "any";
  const st = any ? span / 100 : Math.abs(num(step0) ?? 1) || 1;
  const dec = any ? 6 : Math.max(decimalsOf(st), decimalsOf(min));
  const round = (v) => +v.toFixed(dec);
  const clampV = (v) => (v < min ? min : v > max ? max : v);
  const last = any ? max : round(min + Math.floor(span / st + 1e-9) * st);   // the last step at or under max
  const fracOf = (v) => clamp01((clampV(v) - min) / span);
  const vertical = orientation === "vertical";

  // marks: `true` is a tick at every step (coarser past 20 steps), a list is [{ value, label? }]; entries that are
  // not a mark (null, no value, outside the scale, a repeat) are left out
  const markList = useMemo(() => {
    if (marks === true) {
      const steps = any ? 10 : Math.floor(span / st + 1e-9);
      const every = any ? span / 10 : st * Math.max(1, Math.ceil(steps / 20));
      const out = [];
      for (let v = min, i = 0; v <= max + 1e-9 && i < 1000; i++, v = min + i * every) out.push({ value: round(v) });
      if (out[out.length - 1]?.value !== max && !any && last === max) out.push({ value: max });
      return out;
    }
    if (!Array.isArray(marks)) return [];
    const seen = new Set(), out = [];
    for (const m of marks) {
      const v = num(m && typeof m === "object" ? m.value : m);
      if (v === null || v < min || v > max || seen.has(v)) continue;
      seen.add(v);
      out.push({ value: v, label: m && typeof m === "object" && m.label != null && m.label !== "" ? String(m.label) : undefined });
    }
    return out.sort((a, b) => a.value - b.value);
  }, [marks, min, max, st, any, last]);   // eslint-disable-line react-hooks/exhaustive-deps
  const snapMarks = snap === "marks" && markList.length > 0;
  const markVals = markList.map((m) => m.value);

  // a value: the nearest step (max itself counts, when the step does not divide the range), or the nearest mark
  const quant = (v) => {
    v = clampV(v);
    if (snapMarks) return markVals.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), markVals[0]);
    if (any) return v;
    if (v > last) return v - last >= (max - last) / 2 ? max : last;
    return clampV(round(min + Math.round((v - min) / st) * st));
  };

  // ── the value ──
  const controlled = value !== undefined;
  const seed = () => { const d = num(defaultValue); return quant(d ?? (origin != null && num(origin) !== null ? num(origin) : min)); };
  const [inner, setInner] = useState(seed);
  const restAt = num(origin) !== null ? clampV(num(origin)) : min;
  const shown = controlled ? (num(value) === null ? restAt : clampV(num(value))) : inner;   // drawn clamped, never written back
  const [echo, setEcho] = useState(null);   // what the slider reported to a controlling parent that has not answered yet
  const gRef = useRef(null);   // the gesture in progress (pointer or key), kept out of React state
  if (!gRef.current) gRef.current = { mode: null, id: null, off: 0, finger: 0, start: 0, emitted: new Map(), sx: 0, sy: 0, decay: false, still: 0, settle: 0, key: false, kstart: 0 };
  const G = gRef.current;
  // a value the slider reported in the last second, arriving back from the caller, is its answer, not a value of its own
  const echoes = (v) => { const t = G.emitted.get(v); return t !== undefined && Date.now() - t < 1000; };
  const lastShown = useRef(shown);
  const cur = useRef(shown);   // the value as the slider knows it: what it last reported, or the caller's newer value
  if (lastShown.current !== shown) {
    lastShown.current = shown;
    // the caller confirming the last report, a late answer to an older report (left alone), or a value of its own
    if (shown === cur.current) { if (echo !== null) setEcho(null); }
    else if (!echoes(shown)) { cur.current = shown; if (echo !== null) setEcho(null); }
  }
  const disp = controlled && echo !== null ? echo : shown;
  const fo = num(origin) !== null ? fracOf(num(origin)) : 0;

  const isDisabled = disabled || forceState === "disabled";
  const invalid = !!error || forceState === "error";
  const nf = useMemo(() => { try { return new Intl.NumberFormat(loc, { maximumFractionDigits: any ? 2 : Math.min(20, dec) }); } catch { return new Intl.NumberFormat("en-US"); } }, [loc, any, dec]);
  const fmt = (v) => (formatValue ? String(formatValue(v)) : nf.format(v));
  const markAt = (v) => markList.find((m) => m.label && Math.abs(m.value - v) < 1e-9);
  const valueText = (v) => { const m = !formatValue && markAt(v); return m ? say("markValue", { value: fmt(v), mark: m.label }) : fmt(v); };
  // the widest numbers this scale writes, so the readout and the tag keep one width while they count
  const widest = useMemo(() => {
    const c = [min, max, last, min + st, max - st, restAt, round((min + max) / 2)].filter((v) => v >= min && v <= max).map((v) => fmt(any ? v : quant(v)));
    for (const m of markList) c.push(fmt(m.value));
    return [...new Set(c)];
  }, [min, max, st, restAt, markList, formatValue, nf]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ── the parts ──
  const root = useRef(null);
  const track = useRef(null);
  const lane = useRef(null);
  const thumb = useRef(null);
  const tagEl = useRef(null);
  const ticks = useRef([]);
  const input = useRef(null);
  const setRoot = (el) => { root.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };
  const [domDir, setDomDir] = useState(null);
  // the Theme's direction draws the server's HTML; once mounted, the direction the slider is laid out in decides
  const rtl = (domDir ?? themeDir) === "rtl";
  useIsoLayoutEffect(() => { if (root.current) { const d = getComputedStyle(root.current).direction; if (d !== domDir) setDomDir(d); } });

  // the thumb's place, a share of the lane (0 at min, 1 at max); every moving part is painted from it
  const pos = useMotionValue(fracOf(disp));
  const moverT = useMotionValue("");
  const fillT = useMotionValue("");
  // drawn on the server as they will stand once live: a tag that always shows, a forced scene's held thumb
  const shownAtFirst = tag === "always" || (tag === "hold" && (forceState === "dragging" || forceState === "focus"));
  const tagX = useMotionValue(0);
  const rise = useMotionValue(shownAtFirst ? 0 : 4);
  const tagO = useMotionValue(shownAtFirst ? 1 : 0);
  const knobS = useMotionValue(forceState === "dragging" ? GROW : 1);
  const leanTo = useMotionValue(0);
  const lean = useSpring(leanTo, springOf(MOTION.lean));
  const geo = useRef({ W: 0, tw: 0 });
  const live = useRef({});
  const anims = useRef({}).current;
  const offMV = useMotionValue(0);

  const moverOf = (p) => (vertical ? `translateY(${(-p * 100).toFixed(4)}%)` : `translateX(${((rtl ? -p : p) * 100).toFixed(4)}%)`);
  const fillOf = (p) => {
    const a = Math.min(fo, p), d = Math.abs(p - fo);
    return vertical ? `translateY(${(-a * 100).toFixed(4)}%) scaleY(${d.toFixed(5)})` : `translateX(${((rtl ? -a : a) * 100).toFixed(4)}%) scaleX(${d.toFixed(5)})`;
  };
  const litAt = (f, p) => { const a = Math.min(fo, p), b = Math.max(fo, p); return b - a > 1e-6 && f >= a - 1e-6 && f <= b + 1e-6; };
  if (moverT.get() === "") { moverT.set(moverOf(pos.get())); fillT.set(fillOf(pos.get())); }

  const measure = () => {
    const l = lane.current;
    if (!l) return;
    const r = l.getBoundingClientRect();
    geo.current.W = vertical ? r.height : r.width;
    geo.current.tw = tagEl.current ? tagEl.current.offsetWidth : 0;
    geo.current.half = thumb.current?.firstChild ? thumb.current.firstChild.offsetWidth / 2 : 0;
  };
  // keep the tag inside the track's length at the ends (horizontal only): its body slides in, the thumb stays put
  const tagShift = (p) => {
    const { W, tw, half } = geo.current;
    if (vertical || !W || !tw) return 0;
    const L = W + 2 * half, cx = half + p * W;
    const s = Math.max(0, tw / 2 - cx) - Math.max(0, cx + tw / 2 - L);
    return rtl ? -s : s;
  };
  live.current = { moverOf, fillOf, litAt, tagShift, vertical, rtl, reduce, tagShown: false };
  const paint = (raw) => {
    const L = live.current;
    const p = clamp01(raw);   // a spring that overshoots an end stops dead there: no rubber band on a value control
    moverT.set(L.moverOf(p));
    fillT.set(L.fillOf(p));
    for (const t of ticks.current) if (t?.el) { const on = L.litAt(t.f, p); if (on !== t.el.hasAttribute("data-lit")) on ? t.el.setAttribute("data-lit", "") : t.el.removeAttribute("data-lit"); }
    tagX.set(L.tagShift(p));
    // the lean: against the travel, in proportion to its speed, bounded; upright again once it has been still a moment
    if (L.tagShown && !L.reduce) {
      const v = pos.getVelocity() * geo.current.W;   // px/s along the track, toward max
      const screen = L.vertical ? v : L.rtl ? -v : v;
      const deg = Math.max(-LEAN_MAX, Math.min(LEAN_MAX, screen * LEAN_PER));
      leanTo.set(L.vertical ? (L.rtl ? deg : -deg) : -deg);
      clearTimeout(G.still);
      G.still = setTimeout(() => leanTo.set(0), LEAN_STILL);
    }
  };
  useEffect(() => pos.on("change", paint), []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => offMV.on("change", () => { if (G.mode === "drag" && G.decay) live.current.follow(); }), []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { clearTimeout(G.still); clearTimeout(G.settle); for (const a of Object.values(anims)) a?.stop?.(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined" || !root.current) return;
    const ro = new ResizeObserver(() => { measure(); paint(pos.get()); });
    ro.observe(root.current);
    return () => ro.disconnect();
  }, [vertical]);   // eslint-disable-line react-hooks/exhaustive-deps
  // origin, direction and orientation change how a place is drawn: repaint at once
  useIsoLayoutEffect(() => { paint(pos.get()); }, [fo, rtl, vertical]);   // eslint-disable-line react-hooks/exhaustive-deps

  const stopTravel = () => { anims.travel?.stop(); anims.travel = null; };
  const travelTo = (f, { jump = false } = {}) => {
    stopTravel();
    if (jump || live.current.reduce) { pos.set(f); return; }
    if (Math.abs(pos.get() - f) < 1e-7) return;
    anims.target = f;
    const a = animate(pos, f, springOf(spring));
    anims.travel = a;
    a.then?.(() => { if (anims.travel === a) anims.travel = null; });
  };
  const commit = (v) => {
    if (v === cur.current) return false;
    cur.current = v;
    G.emitted.set(v, Date.now());
    if (G.emitted.size > 64) G.emitted.delete(G.emitted.keys().next().value);
    if (!controlled) setInner(v); else setEcho(v);
    onChange?.(v);
    return true;
  };
  // after a gesture, a controlled slider whose `value` did not follow goes back to `value`
  const settleLater = () => {
    clearTimeout(G.settle);
    if (!controlled) return;
    G.settle = setTimeout(() => {
      const l = live.current;
      if (G.mode || G.key || l.shown === cur.current) return;
      G.emitted.clear();   // from here on an answer that arrives is the caller's own value
      cur.current = l.shown;
      setEcho(null);
      travelTo(l.fracOf(l.shown));
    }, 300);
  };
  live.current.shown = shown;
  live.current.fracOf = fracOf;

  // ── pointer ──
  const fOf = (e) => {
    const r = lane.current.getBoundingClientRect();
    if (vertical) return (r.bottom - e.clientY) / (r.height || 1);
    return (rtl ? r.right - e.clientX : e.clientX - r.left) / (r.width || 1);
  };
  const valueAt = (f) => min + clamp01(f) * span;
  function follow() {
    const p = clamp01(G.finger + (G.decay ? offMV.get() : G.off));   // at either end the thumb stops dead
    pos.set(p);
    // while the thumb is still closing on the finger after a press, the value is where the finger is
    commit(quant(valueAt(G.decay ? G.finger : p)));
  }
  live.current.follow = follow;
  const press = (e) => {
    const f = clamp01(fOf(e));
    const v = quant(valueAt(f));
    G.finger = f;
    G.mode = "travel";
    commit(v);
    setHeld(true);
    travelTo(fracOf(v));
  };
  const [held, setHeld] = useState(false);
  const down = (e) => {
    if (isDisabled || G.mode) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const onThumb = !!thumb.current?.contains(e.target);
    if (readOnly) { thumb.current?.setAttribute("data-pointer", ""); thumb.current?.focus({ preventScroll: true }); return; }
    clearTimeout(G.settle);
    G.id = e.pointerId; G.start = cur.current; G.sx = e.clientX; G.sy = e.clientY; G.decay = false;
    measure();
    try { track.current.setPointerCapture(e.pointerId); } catch {}
    if (e.pointerType !== "touch") e.preventDefault();   // no text selection; focus is given below
    thumb.current?.setAttribute("data-pointer", "");
    thumb.current?.focus({ preventScroll: true });
    if (onThumb) {
      // a thumb caught on its way is held where it was caught, and the value is that place
      const moving = !!anims.travel;
      stopTravel(); anims.off?.stop();
      if (moving) commit(quant(valueAt(clamp01(pos.get()))));
      G.finger = fOf(e);
      G.off = pos.get() - G.finger;   // the thumb keeps its place under the finger
      G.mode = "drag";
      setHeld(true);
    } else if (e.pointerType === "touch") {
      G.mode = "pending";   // a page scroll may start here: nothing changes until it is a tap or a drag along the track
    } else press(e);
  };
  const move = (e) => {
    if (e.pointerId !== G.id || !G.mode) return;
    if (G.mode === "pending") {
      const along = vertical ? Math.abs(e.clientY - G.sy) : Math.abs(e.clientX - G.sx);
      if (along < 4) return;
      press(e);
    }
    G.finger = fOf(e);
    if (G.mode === "travel") {
      // the hand takes the travelling thumb over where it is: the distance to the finger closes on the spring
      const v = pos.getVelocity();
      stopTravel();
      G.mode = "drag";
      if (live.current.reduce) { G.off = 0; G.decay = false; }
      else { offMV.set(pos.get() - G.finger); G.decay = true; anims.off = animate(offMV, 0, { ...springOf(spring), velocity: v }); }
    }
    if (G.mode === "drag") follow();
  };
  const end = (e) => {
    if (e && e.pointerId !== G.id) return;
    const was = G.mode;
    if (!was) return;
    if (e?.type === "pointerup" && was === "pending") press(e);
    const id = G.id;
    G.mode = null; G.id = null; G.decay = false;
    try { track.current.releasePointerCapture(id); } catch {}
    anims.off?.stop();
    setHeld(false);
    leanTo.set(0);
    if (was === "pending" && e?.type !== "pointerup") return;   // the page scrolled: nothing happened
    travelTo(fracOf(cur.current));   // comes to rest on its value (a step, or with snap "marks" the nearest mark)
    if (cur.current !== G.start) onChangeEnd?.(cur.current);
    settleLater();
  };
  // a value, scale or disabled that changes under a drag drops the reader's hold: the thumb goes to the new truth
  // from where it is, and nothing is reported for a change that was not the reader's
  const prev = useRef({ shown, min, max, st, isDisabled, snapMarks });
  useIsoLayoutEffect(() => {
    const p = prev.current;
    const scale = p.min !== min || p.max !== max || p.st !== st || p.snapMarks !== snapMarks;
    const outside = controlled && p.shown !== shown && !echoes(shown);
    prev.current = { shown, min, max, st, isDisabled, snapMarks };
    if (G.mode && (scale || outside || (isDisabled && !p.isDisabled))) {
      const id = G.id;
      G.mode = null; G.id = null; G.decay = false; anims.off?.stop();
      try { track.current?.releasePointerCapture(id); } catch {}
      cur.current = shown; setEcho(null); setHeld(false); leanTo.set(0);
      travelTo(fracOf(shown));
      return;
    }
    if (G.mode) return;
    const f = fracOf(disp);
    if (anims.travel ? Math.abs(anims.target - f) > 1e-7 : Math.abs(pos.get() - f) > 1e-7) travelTo(f);
  });

  // ── keys ──
  const keyStep = (dir, n) => {
    const v = cur.current;
    if (snapMarks) {
      if (dir > 0) { const t = n > 1 ? v + n * st : v; return markVals.find((m) => m > v + 1e-9 && m >= t - 1e-9) ?? markVals.filter((m) => m > v + 1e-9)[0] ?? v; }
      const t = n > 1 ? v - n * st : v; const below = markVals.filter((m) => m < v - 1e-9); return [...below].reverse().find((m) => m <= t + 1e-9) ?? below[below.length - 1] ?? v;
    }
    if (any) return clampV(round(v + dir * n * st));
    if (dir > 0) { const q = round(min + (Math.floor((v - min) / st + 1e-9) + n) * st); return q > last ? max : q; }
    const q = round(min + (Math.ceil((v - min) / st - 1e-9) - n) * st);
    return q < min ? min : q;
  };
  const onKey = (e) => {
    if (isDisabled || readOnly || G.mode) return;
    const fwd = rtl ? -1 : 1;   // the arrow that points to the end of the line adds
    const big = largeStep != null && num(largeStep) ? Math.max(1, Math.round(Math.abs(num(largeStep)) / st)) : Math.max(1, Math.round(span / 10 / st));
    let next = null;
    switch (e.key) {
      case "ArrowRight": next = keyStep(fwd, 1); break;
      case "ArrowLeft": next = keyStep(-fwd, 1); break;
      case "ArrowUp": next = keyStep(1, 1); break;
      case "ArrowDown": next = keyStep(-1, 1); break;
      case "PageUp": next = keyStep(1, big); break;
      case "PageDown": next = keyStep(-1, big); break;
      case "Home": next = snapMarks ? markVals[0] : min; break;
      case "End": next = snapMarks ? markVals[markVals.length - 1] : max; break;
      default: return;
    }
    e.preventDefault();
    setKeyVis(true);   // from the keyboard now: the tag shows (with tag "hold")
    if (!G.key) { G.key = true; G.kstart = cur.current; clearTimeout(G.settle); }
    if (commit(next)) travelTo(fracOf(next), { jump: e.repeat });   // a held key: the thumb keeps up with the value
  };
  const keyEnd = () => {
    if (!G.key) return;
    G.key = false;
    if (cur.current !== G.kstart) onChangeEnd?.(cur.current);
    settleLater();
  };
  const [keyVis, setKeyVis] = useState(false);

  // labelled marks: a pointer press sends the thumb there (keys already reach every value, so they are no Tab stop)
  const toMark = (v) => {
    if (isDisabled || G.mode) return;
    // the marks are hidden from screen readers and out of the tab order: a press on one hands focus to the thumb,
    // as a press on the track does, so the arrow keys carry on from there and focus never rests in a hidden part
    thumb.current?.setAttribute("data-pointer", "");
    thumb.current?.focus({ preventScroll: true });
    if (readOnly) return;
    const start = cur.current;
    const q = snapMarks ? v : quant(v);
    clearTimeout(G.settle);
    if (commit(q)) { travelTo(fracOf(q)); onChangeEnd?.(q); settleLater(); }
    else if (q === start) travelTo(fracOf(q));
  };

  // form reset brings back the default (and tells a controlling parent)
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const h = () => {
      const l = live.current;
      const d = l.seed();
      if (!l.controlled) l.setInner(d);
      if (d !== l.cur.current) { l.cur.current = d; l.onChange?.(d); l.onChangeEnd?.(d); }
      l.travelTo(l.fracOf(d));
    };
    form.addEventListener("reset", h);
    return () => form.removeEventListener("reset", h);
  }, [!!name]);   // eslint-disable-line react-hooks/exhaustive-deps
  Object.assign(live.current, { seed, controlled, setInner, cur, onChange, onChangeEnd, travelTo });

  // ── the tag and the held look ──
  const scene = forceState === "dragging" ? "dragging" : forceState === "focus" ? "focus" : null;
  const isHeld = held || scene === "dragging";
  const tagShown = tag === "always" || (tag === "hold" && (isHeld || keyVis || scene === "focus"));
  live.current.tagShown = tagShown;
  const riseFrom = vertical ? (rtl ? -4 : 4) : 4;
  const first = useRef(true);
  useIsoLayoutEffect(() => {
    const now = first.current;
    first.current = false;
    if (now) { tagO.set(tagShown ? 1 : 0); rise.set(tagShown ? 0 : riseFrom); knobS.set(isHeld && !reduce ? GROW : 1); measure(); tagX.set(tagShift(pos.get())); return; }
    anims.tagO?.stop(); anims.rise?.stop(); anims.knob?.stop();
    if (tagShown) measure();
    tagX.set(tagShift(pos.get()));
    anims.tagO = animate(tagO, tagShown ? 1 : 0, reduce ? { duration: 0.12, ease: "linear" } : springOf(MOTION.lift));
    if (reduce) rise.set(0); else anims.rise = animate(rise, tagShown ? 0 : riseFrom, springOf(MOTION.lift));
    if (reduce) knobS.set(1); else anims.knob = animate(knobS, isHeld ? GROW : 1, springOf(MOTION.lift));
    if (!tagShown || reduce) leanTo.set(0);
  }, [tagShown, isHeld, reduce]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ── markup ──
  const text = label;
  const labelId = uid + "l";
  const msgId = uid + "m";
  const hasMsg = !!(hint || error);
  const describedBy = [hasMsg ? msgId : null, ariaDescribedBy].filter(Boolean).join(" ") || undefined;
  const p0 = pos.get();
  ticks.current = [];
  const lengthCss = length == null || length === "" ? undefined : typeof length === "number" ? length + "px" : String(length);

  return (
    <>{sheetTag}{sheetTag2}<div
      ref={setRoot}
      className={"ts-slider" + (className ? " " + className : "")}
      style={lengthCss && vertical ? { "--sl-length": lengthCss, ...style } : style}
      {...rest}
      data-size={size}
      data-orientation={vertical ? "vertical" : "horizontal"}
      data-length={vertical && lengthCss ? "" : undefined}
      data-disabled={flag(isDisabled)}
      data-readonly={flag(readOnly)}
      data-invalid={flag(invalid)}
      data-dragging={flag(isHeld)}
    >
      {(text || showValue) && (
        <div className="ts-slider__head">
          {text && <FieldLabel as="span" id={labelId}>{text}</FieldLabel>}
          {showValue && (
            <span className="ts-slider__out" aria-hidden>
              {widest.map((w) => <span key={"w" + w} className="ts-slider__sizer">{w}</span>)}
              <span>{fmt(disp)}</span>
            </span>
          )}
        </div>
      )}
      <div className="ts-slider__body">
        <div ref={track} className="ts-slider__track" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={(e) => G.mode && end({ pointerId: e.pointerId, type: "pointerup-lost" })}>
          <span className="ts-slider__rail" aria-hidden>
            {fo === 0 && <span className="ts-slider__cap" data-end="start" />}
            {fo === 1 && <span className="ts-slider__cap" data-end="end" />}
            <motion.span className="ts-slider__fill" style={{ transform: fillT }} />
          </span>
          {markList.length > 0 && (
            <span className="ts-slider__ticks" aria-hidden>
              {markList.map((m, i) => {
                const f = fracOf(m.value);
                return <span key={"t" + m.value} ref={(el) => { ticks.current[i] = { el, f }; }} className="ts-slider__tick" style={{ "--sl-at": (f * 100).toFixed(4) + "%" }} data-lit={flag(litAt(f, p0))} />;
              })}
            </span>
          )}
          <span ref={lane} className="ts-slider__lane">
            <motion.span className="ts-slider__mover" style={{ transform: moverT }}>
              <span
                ref={thumb}
                className="ts-slider__thumb"
                role="slider"
                tabIndex={isDisabled ? -1 : 0}
                aria-labelledby={text ? labelId : undefined}
                aria-label={text ? undefined : ariaLabel || say("name")}
                aria-describedby={describedBy}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={disp}
                aria-valuetext={valueText(disp)}
                aria-orientation={vertical ? "vertical" : "horizontal"}
                aria-disabled={isDisabled || undefined}
                aria-readonly={readOnly || undefined}
                aria-invalid={invalid || undefined}
                data-force={scene === "focus" ? "focus" : undefined}
                onKeyDown={(e) => { if (e.key !== "Tab" && e.key !== "Shift") e.currentTarget.removeAttribute("data-pointer"); onKey(e); }}
                onKeyUp={keyEnd}
                onFocus={(e) => { let v = false; try { v = e.currentTarget.matches(":focus-visible") && !e.currentTarget.hasAttribute("data-pointer"); } catch {} setKeyVis(v); }}
                onBlur={(e) => { e.currentTarget.removeAttribute("data-pointer"); setKeyVis(false); keyEnd(); }}
              >
                <motion.span className="ts-slider__knob" style={{ scale: knobS }} />
                {tag !== "never" && (
                  <motion.span ref={tagEl} className="ts-slider__tag" aria-hidden style={vertical ? { x: rise, rotate: lean, opacity: tagO } : { x: tagX, y: rise, rotate: lean, opacity: tagO }}>
                    {widest.map((w) => <span key={"w" + w} className="ts-slider__sizer">{w}</span>)}
                    <span>{fmt(disp)}</span>
                  </motion.span>
                )}
              </span>
            </motion.span>
          </span>
        </div>
        {markList.some((m) => m.label) && (
          <div className="ts-slider__marks" aria-hidden>
            {markList.filter((m) => m.label).map((m) => {
              const f = fracOf(m.value);
              const edge = vertical ? undefined : f <= 0 ? "start" : f >= 1 ? "end" : undefined;
              return (
                <button key={"m" + m.value} type="button" tabIndex={-1} className="ts-slider__mark" data-edge={edge} data-on={flag(Math.abs(m.value - disp) < 1e-9)}
                  style={{ "--sl-at": (f * 100).toFixed(4) + "%" }} disabled={isDisabled} onMouseDown={(e) => e.preventDefault()} onClick={() => toMark(m.value)}>
                  {m.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <FieldMessage id={msgId} hint={hint} error={error || ""} />
      {name && <input ref={input} type="hidden" name={name} value={String(disp)} disabled={isDisabled} />}
    </div></>
  );
});

// ── the gallery sample (`demo`): a sound and text setting, not a bare track ──────────────────────────────────────
const SIZES = [14, 16, 18, 20, 22];
const SIZE_NAMES = { 14: "Small", 16: "Default", 18: "Large", 20: "Larger", 22: "Largest" };
const SliderDemo = forwardRef(function SliderDemo({ className, style, forceState, spring, size, labels, ...rest }, ref) {
  const sheetTag = useStyles("ts-slider", CSS);
  const reduce = useReducedMotion();
  const titleId = useId();
  const [volume, setVolume] = useState(64);
  const [balance, setBalance] = useState(-10);
  const [textSize, setTextSize] = useState(16);
  const sample = useRef(null);
  const scale = useMotionValue(1);
  useEffect(() => {
    const k = textSize / 16;
    if (reduce) { scale.set(k); return; }
    const a = animate(scale, k, springOf(spring));
    return () => a.stop();
  }, [textSize, reduce]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>{sheetTag}<section ref={ref} className={"ts-slider-demo" + (className ? " " + className : "")} style={style} aria-labelledby={titleId} {...rest}>
      <div className="ts-slider-demo__head">
        <h3 id={titleId} className="ts-slider-demo__title">Sound and text</h3>
        <p className="ts-slider-demo__sub">Northwind's counter display, where orders are called.</p>
      </div>
      <Slider label="Volume" value={volume} onChange={setVolume} formatValue={(v) => `${v}%`} size={size} spring={spring} labels={labels}
        forceState={forceState} error={forceState === "error" ? "Couldn't save the volume. Try again." : undefined} />
      <Slider label="Balance" min={-50} max={50} origin={0} value={balance} onChange={setBalance} size={size} spring={spring} labels={labels}
        formatValue={(v) => (v === 0 ? "Centre" : v < 0 ? `L ${-v}` : `R ${v}`)}
        marks={[{ value: -50, label: "L" }, { value: 0 }, { value: 50, label: "R" }]} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Slider label="Text size" min={14} max={22} step={2} value={textSize} onChange={setTextSize} snap="marks" size={size} spring={spring} labels={labels}
          formatValue={(v) => SIZE_NAMES[v] ?? `${v}px`} marks={SIZES.map((v) => ({ value: v, label: SIZE_NAMES[v] }))} />
        <div className="ts-slider-demo__preview" aria-hidden>
          <motion.span ref={sample} className="ts-slider-demo__sample" style={{ scale }}>Order 1042 is ready to collect.</motion.span>
        </div>
      </div>
    </section></>
  );
});
