"use client";
import { forwardRef, useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, animate, useMotionValue } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, usePhrases, itemAttrs } from "../_shared/theme.jsx";
import { useFieldStyles, FieldMessage } from "../_shared/field.jsx";
import { Icon } from "../_shared/icons.jsx";
import { colourOnly, usePainted } from "../swatch/index.jsx";

// the named springs: the ring travels and the chip dips on snappy, the check lands on settle
const SNAPPY = { type: "spring", stiffness: 420, damping: 34 };
const SETTLE = { type: "spring", stiffness: 220, damping: 24 };
// the journey ends when the ring is within half a pixel, so the option's own ring takes over without a wait
const TRAVEL = { ...SNAPPY, restDelta: 0.5, restSpeed: 10 };
const STILL = { duration: 0 };
// Every word it says, in English; read through usePhrases, so `labels` or a Theme's Phrasebook can replace any.
const WORDS = { none: "None" };
const REQUIRED_MSG = "Choose a colour";

// Sample content (demo only): a label colour for a card on Quillmoor, the invented writing workspace. The colours
// are a person's own choices, not the theme's, so they are plain CSS colour names and stay the same in both modes.
const DEMO = {
  label: "Label colour",
  options: [
    { value: "tomato", label: "Tomato" },
    { value: "darkorange", label: "Orange" },
    { value: "goldenrod", label: "Gold" },
    { value: "seagreen", label: "Green" },
    { value: "royalblue", label: "Blue" },
    { value: "rebeccapurple", label: "Purple" },
    { value: "slategray", label: "Slate" },
    { value: "", label: "No colour" },
  ],
  defaultValue: "royalblue",
};
const EMPTY = [];

// The names without the library's prefix (--sg-*) are the component's own working values, not for callers.
// An option is the chip and 7px of room each way: the ring of the chosen one sits 2 to 4px out, the focus ring 5
// to 7px out, so both are drawn inside the option's own box and a touch lands inside it too. The list starts that
// 7px early, so the first chip lines up with the legend.
const CSS = `
.ts-swatches{--sg-d:28px;--sg-o:calc((var(--sg-d) + 14px) * var(--ts-size,1));--sg-pad:calc(7px * var(--ts-size,1));
  box-sizing:border-box;border:0;margin:0;padding:0;min-width:0;max-width:100%;font-family:var(--ts-font);color:var(--ts-ink)}
.ts-swatches[data-size=sm]{--sg-d:20px}
.ts-swatches[data-size=lg]{--sg-d:36px}
.ts-swatches__legend{padding:0;margin:0;font-size:calc(13px * var(--ts-size,1));font-weight:550;letter-spacing:-.005em;color:var(--ts-ink)}
.ts-swatches__legend .req{margin-inline-start:4px;font-weight:400;color:var(--ts-ink2)}
.ts-swatches__list{position:relative;display:flex;flex-wrap:wrap;gap:var(--ts-swatch-group-gap,0px);margin-inline-start:calc(var(--sg-pad) * -1)}
.ts-swatches__opt{position:relative;flex:none;display:grid;place-items:center;width:var(--sg-o);height:var(--sg-o);border-radius:50%;-webkit-tap-highlight-color:transparent}
.ts-swatches__input{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;opacity:0;cursor:pointer;z-index:1;appearance:none;-webkit-appearance:none}
.ts-swatches__input:disabled{cursor:not-allowed}
/* the chip: a checker shows through a colour that is not solid, and stands for no colour at all */
.ts-swatches__chip{position:relative;display:block;width:calc(var(--sg-d) * var(--ts-size,1));height:calc(var(--sg-d) * var(--ts-size,1));overflow:hidden;border-radius:50%;
  background:repeating-conic-gradient(color-mix(in srgb,var(--ts-ink) 16%,transparent) 0 25%,transparent 0 50%) 0 0/8px 8px}
.ts-swatches[data-shape=rounded] .ts-swatches__chip{border-radius:var(--ts-swatch-group-chip-radius,var(--ts-radius-sm))}
.ts-swatches__input:disabled + .ts-swatches__chip{opacity:.4}
/* its own edge keeps a colour close to the surface visible; the colour is never eased (see Swatch) */
.ts-swatches .ts-swatches__fill{position:absolute;inset:0;border-radius:inherit;transition:none;
  box-shadow:inset 0 0 0 1px var(--ts-swatch-group-chip-line,color-mix(in srgb,var(--ts-ink) 16%,transparent))}
.ts-swatches__chip,.ts-swatches__fill{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ts-swatches__mark{position:absolute;inset:0;display:grid;place-items:center;color:var(--ts-black)}
.ts-swatches__mark[data-on=dark]{color:var(--ts-white)}
.ts-swatches__mark[data-on=clear]{color:var(--ts-ink)}
/* not known yet (a variable, on a server's page): the page's ink with the page's ground around it reads on anything */
.ts-swatches__mark[data-on=clear] svg{filter:drop-shadow(0 0 1px var(--ts-bg)) drop-shadow(0 0 1px var(--ts-bg))}
.ts-swatches__mark svg{width:58%;height:58%}
/* the ring. At rest the chosen option draws its own, in CSS, so it is right on a server's page, at any size and
   after any change above. One more ring belongs to the group and is seen only while it travels from the old
   choice to the new one. */
.ts-swatches__halo,.ts-swatches__ring{position:absolute;border-radius:50%;pointer-events:none;opacity:0;box-shadow:inset 0 0 0 2px var(--ts-swatch-group-ring-line,var(--ts-ink))}
.ts-swatches__halo{inset:calc(var(--sg-pad) - 4px);transition:opacity .15s}
.ts-swatches__ring{left:calc(var(--sg-pad) - 4px);top:calc(var(--sg-pad) - 4px);width:calc(var(--sg-o) - 2 * var(--sg-pad) + 8px);height:calc(var(--sg-o) - 2 * var(--sg-pad) + 8px);will-change:transform}
.ts-swatches[data-shape=rounded] :is(.ts-swatches__halo,.ts-swatches__ring){border-radius:calc(var(--ts-swatch-group-chip-radius,var(--ts-radius-sm)) + 4px)}
.ts-swatches__opt:not([data-checked]) .ts-swatches__input:not(:disabled):hover ~ .ts-swatches__halo,.ts-swatches__opt[data-force=hover]:not([data-checked]) .ts-swatches__halo{opacity:.28}
.ts-swatches__opt[data-checked] .ts-swatches__halo{opacity:1;transition:none}
.ts-swatches__opt[data-checked] .ts-swatches__input:disabled ~ .ts-swatches__halo{opacity:.45}
.ts-swatches__list[data-travel] .ts-swatches__opt[data-checked] .ts-swatches__input ~ .ts-swatches__halo{opacity:0}
.ts-swatches__list[data-travel] .ts-swatches__ring{opacity:1}
.ts-swatches__input:focus-visible + .ts-swatches__chip,.ts-swatches__opt[data-force=focus] .ts-swatches__chip{outline:2px solid var(--ts-focus);outline-offset:calc(var(--sg-pad) - 2px)}
.ts-swatches__msg{margin-top:2px}
/* touch, and a narrow window: larger chips, and every option's box is a 44px target at least, whatever the gap */
@media (max-width:640px),(pointer:coarse){
  .ts-swatches{--sg-d:36px;--sg-o:max(44px,calc((var(--sg-d) + 14px) * var(--ts-size,1)))}
  .ts-swatches[data-size=sm]{--sg-d:30px}
  .ts-swatches[data-size=lg]{--sg-d:40px}
}
@media (prefers-reduced-motion:reduce){.ts-swatches__halo{transition:none}}
/* forced colours repaint everything; a chip has to stay the colour it offers, and the choice and the focus take the
   system's own colours */
@media (forced-colors:active){
  .ts-swatches__chip,.ts-swatches__fill{forced-color-adjust:none}
  .ts-swatches__chip{outline:1px solid CanvasText;outline-offset:-1px}
  .ts-swatches__halo,.ts-swatches__ring{box-shadow:none;outline:2px solid CanvasText;outline-offset:-2px}
  .ts-swatches__input:focus-visible + .ts-swatches__chip{outline:2px solid Highlight;outline-offset:calc(var(--sg-pad) - 2px)}
}
`;
registerStyles("ts-swatch-group", CSS);

const on = (v) => (v ? "" : undefined);
const optionOf = (o) => (typeof o === "string" ? { value: o } : o && typeof o === "object" ? { ...o, value: o.value ?? "" } : { value: String(o ?? "") });
const DEV = typeof process === "undefined" || process.env?.NODE_ENV !== "production";
const warned = new Set();
const warn = (text) => { if (DEV && !warned.has(text)) { warned.add(text); console.warn("SwatchGroup: " + text); } };

/** One colour to choose: a native radio laid over a chip. */
function Choice({ option, index, chosen, off, groupName, required, noneLabel, force, reduce, register, choose }) {
  const box = useRef(null);
  const fill = useRef(null);
  const input = useRef(null);
  const colour = colourOnly(option.color ?? option.value);
  const seen = usePainted(fill, colour, chosen);   // only the chosen chip carries a check, so only it needs its ink
  const empty = !colour || seen.bad;   // no colour: the checker alone, the choice of "none"
  const dip = useMotionValue(1);   // the chip's scale: set down and let go when it is chosen
  const was = useRef(chosen);
  useEffect(() => {
    if (chosen && !was.current && !reduce) { dip.jump(0.9); animate(dip, 1, SNAPPY); }
    was.current = chosen;
  }, [chosen]); // eslint-disable-line
  useIsoLayoutEffect(() => { register(index, box.current); return () => register(index, null); }, [index]); // eslint-disable-line
  // the native radio always shows what React shows (a form reset can move it underneath)
  useIsoLayoutEffect(() => { if (input.current) input.current.checked = chosen; });
  return (
    <label ref={box} className="ts-swatches__opt" data-checked={on(chosen)} data-disabled={on(off)} data-empty={on(empty)} data-force={force} title={option.label || undefined}>
      <input
        {...itemAttrs(option)}
        ref={input}
        type="radio"
        className="ts-swatches__input"
        name={groupName.name}
        form={groupName.form}
        value={String(option.value)}
        checked={chosen}
        disabled={off}
        required={required}
        aria-label={option.label || (empty ? noneLabel : colour)}
        onChange={(e) => choose(option, e)}
      />
      <motion.span className="ts-swatches__chip" aria-hidden style={{ scale: dip }}>
        <span ref={fill} className="ts-swatches__fill" style={empty ? undefined : { backgroundColor: colour }} />
        <motion.span className="ts-swatches__mark" data-on={empty || seen.lightInk == null ? "clear" : seen.lightInk ? "dark" : undefined} initial={false}
          animate={{ opacity: chosen ? 1 : 0, scale: chosen ? 1 : 0.4 }} transition={reduce ? STILL : SETTLE}>
          <Icon name="check" stroke={2.6} />
        </motion.span>
      </motion.span>
      <span className="ts-swatches__halo" aria-hidden />
    </label>
  );
}

/**
 * SwatchGroup — a handful of colours to choose one from: a label colour, an accent, a tag.
 * Native radios with one name: one Tab stop, arrow keys move and choose (wrapping, skipping disabled ones),
 * `required` and a form's reset behave natively. Each option is a colour, or an object with a `value` to store, the
 * `color` to paint and a `label` to say; an option with no colour is the choice of "none" and shows a checker.
 * Signature: the chosen chip carries a ring and a check drawn in ink that reads on that colour, so the choice
 * never rests on colour alone. When the choice changes one ring travels from the old chip to the new one on a
 * spring and the new chip dips. At rest the ring is the chosen option's own, drawn in CSS, so it is right on a
 * server's page and after any change of size; the travelling ring is measured against the group, never a layoutId.
 * The ref goes to the <fieldset>; ref.current.focus() focuses the chosen radio, or the first enabled one.
 */
export const SwatchGroup = forwardRef(function SwatchGroup({
  options,
  value,
  defaultValue,
  onChange,
  label = "",
  size = "md",
  shape = "circle",
  disabled = false,
  required = false,
  name,
  id,
  error,
  labels,
  demo = false,
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-swatch-group", CSS);
  const sheetTag2 = useFieldStyles();
  const reduce = useReducedMotion();
  const uid = useId();
  const useDemo = demo && !options;
  const list = (options ?? (useDemo ? DEMO.options : EMPTY)).map(optionOf);
  const legend = label || (useDemo ? DEMO.label : "");
  const initial = defaultValue !== undefined ? defaultValue : useDemo ? DEMO.defaultValue : null;
  const [inner, setInner] = useState(initial);
  const controlled = value !== undefined;
  let selected = controlled ? value : inner;
  const isDisabled = disabled || forceState === "disabled";
  const shownError = error || (forceState === "error" ? REQUIRED_MSG : "");
  const firstEnabled = list.findIndex((o) => !o.disabled);
  // the forced states land on the first enabled option, so "selected" shows that one chosen
  if (forceState === "selected") selected = list[firstEnabled]?.value;
  // one option is the chosen one: the first whose value is the group's (a value given twice is the caller's slip)
  const chosenIndex = selected === null || selected === undefined ? -1 : list.findIndex((o) => o.value === selected);
  const say = usePhrases("swatch-group", WORDS, labels);
  // Radios are one group by their name. With no `name` of the caller's they get one of their own and are kept out
  // of any form around them, so a form is never sent a field nobody asked for.
  const groupName = name ? { name, form: undefined } : { name: uid + "n", form: "" };
  // What a developer should hear about, once each, in the browser's console after the group is on the page. Never
  // while a server renders (its log is no place for them), and a group with no swatches yet has no name to miss.
  const unnamed = list.length > 0 && !legend && !rest["aria-label"] && !rest["aria-labelledby"];
  useEffect(() => {
    if (!DEV) return;
    if (new Set(list.map((o) => String(o.value))).size !== list.length) warn("two options have the same value; the first one is treated as the chosen one.");
    if (required && !name) warn("`required` needs a `name`: without one the group is kept out of the form, so the form is not held back.");
    if (unnamed) warn("give the group a `label`, or an `aria-label`, so it has a name.");
  });

  const boxes = useRef(new Map());
  const listRef = useRef(null);
  const root = useRef(null);
  const [, bump] = useState(0);

  const choose = (option, e) => {
    if (isDisabled) return;
    if (!controlled) setInner(option.value);
    onChange?.(option.value, option, e);
  };
  const register = useCallback((i, el) => { if (el) boxes.current.set(i, el); else boxes.current.delete(i); }, []);

  // ---- the travelling ring ----
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [travel, setTravel] = useState(false);
  const journey = useRef({ n: 0, under: false, from: chosenIndex, value: selected });
  // an option's place in the list's own (untransformed) coordinates: rect differences divided by the list's scale
  const placeOf = (el) => {
    const box = listRef.current;
    if (!box || !el) return null;
    const b = box.getBoundingClientRect();
    const w = box.offsetWidth;
    if (!w || !b.width) return null;
    const k = b.width / w;
    const r = el.getBoundingClientRect();
    return { x: (r.left - b.left) / k, y: (r.top - b.top) / k };
  };
  useIsoLayoutEffect(() => {
    const j = journey.current;
    const from = j.from, sameValue = j.value === selected;
    j.from = chosenIndex; j.value = selected;
    if (from === chosenIndex) return;
    const start = placeOf(boxes.current.get(from)), end = placeOf(boxes.current.get(chosenIndex));
    // no journey for a first choice, a choice taken away, the same choice in a new place (the list was reordered),
    // or under reduced motion: the option's own ring is simply there
    if (reduce || sameValue || from < 0 || chosenIndex < 0 || !start || !end) {
      j.n++; j.under = false; x.stop(); y.stop(); setTravel(false);
      return;
    }
    if (!j.under) { x.jump(start.x); y.jump(start.y); }   // put there with no speed; one already under way carries on from where it is
    const mine = ++j.n;
    j.under = true;
    setTravel(true);
    Promise.all([animate(x, end.x, TRAVEL), animate(y, end.y, TRAVEL)]).then(() => {
      if (journey.current.n !== mine) return;
      journey.current.under = false;
      setTravel(false);
    });
  }, [chosenIndex, selected]); // eslint-disable-line
  useEffect(() => () => { journey.current.n++; x.stop(); y.stop(); }, []); // eslint-disable-line

  // form reset: back to defaultValue (the radios are controlled, so the browser's own reset would not stick)
  const now = useRef({});
  now.current = { initial, controlled, selected, onChange };
  useEffect(() => {
    const form = root.current?.form;
    if (!form) return;
    const h = () => {
      const l = now.current;
      if (!l.controlled) setInner(l.initial);
      if (l.selected !== l.initial) l.onChange?.(l.initial, null, null);
      setTimeout(() => bump((n) => n + 1), 0);
    };
    form.addEventListener("reset", h);
    return () => form.removeEventListener("reset", h);
  }, []);

  const setRef = useCallback((el) => {
    if (el && !Object.prototype.hasOwnProperty.call(el, "focus")) {
      el.focus = (opts) => {
        const t = el.querySelector("input[type=radio]:checked:not(:disabled)") || el.querySelector("input[type=radio]:not(:disabled)");
        if (t) t.focus(opts); else HTMLElement.prototype.focus.call(el, opts);
      };
    }
    root.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  }, [ref]);

  if (!list.length) return null;
  const legendId = uid + "lg";
  const errId = uid + "er";
  const sized = size === "sm" || size === "lg" ? size : undefined;   // md is the default: no attribute
  const force = forceState === "hover" || forceState === "focus" ? forceState : undefined;
  const { "aria-describedby": ariaDescribedBy, ...attrs } = rest;

  return (
    <>{sheetTag}{sheetTag2}<fieldset
      ref={setRef}
      id={id}
      {...attrs}
      role="radiogroup"
      className={"ts-swatches" + (className ? " " + className : "")}
      data-size={sized}
      data-shape={shape === "rounded" ? "rounded" : undefined}
      data-disabled={on(isDisabled)}
      data-invalid={on(!!shownError)}
      style={style}
      disabled={isDisabled}
      aria-labelledby={legend ? legendId : attrs["aria-labelledby"]}
      aria-describedby={[shownError ? errId : null, ariaDescribedBy].filter(Boolean).join(" ") || undefined}
      aria-required={required || undefined}
      aria-invalid={shownError ? true : undefined}
    >
      {legend && <legend id={legendId} className="ts-swatches__legend">{legend}{required && <span className="req" aria-hidden>*</span>}</legend>}
      <div className="ts-swatches__list" ref={listRef} data-travel={on(travel)}>
        {list.map((o, i) => (
          <Choice key={i} option={o} index={i} chosen={i === chosenIndex} off={isDisabled || !!o.disabled} groupName={groupName} required={required}
            noneLabel={say("none")} force={i === firstEnabled ? force : undefined} reduce={reduce} register={register} choose={choose} />
        ))}
        <motion.span className="ts-swatches__ring" aria-hidden style={{ x, y }} />
      </div>
      {shownError && <div className="ts-swatches__msg"><FieldMessage id={errId} error={shownError} /></div>}
    </fieldset></>
  );
});
