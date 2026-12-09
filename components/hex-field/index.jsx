"use client";
import { forwardRef, useEffect, useRef, useState } from "react";
import { motion, animate, useAnimationControls, useMotionValue } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, usePhrases, flag, isComposing } from "../_shared/theme.jsx";
import { useFieldStyles, useLabelStyles, useFieldIds, useShake, useRevealErrors, FieldLabel, FieldMessage } from "../_shared/field.jsx";
import { readColour } from "../swatch/index.jsx";

// the named spring: the chip dips on snappy when a new colour lands
const SNAPPY = { type: "spring", stiffness: 420, damping: 34 };

/** The field's words in English, read through usePhrases: the `messages` prop wins, then a Phrasebook given to
 *  <Theme>. */
const WORDS = {
  required: "Enter a colour",
  invalid: "Enter a valid colour",
  solid: "Enter a colour with no transparency",
};
/** Neutral error copy (the English table). Override any of these through the `messages` prop. */
export const DEFAULT_MESSAGES = WORDS;

// sample content, shown only with `demo` and only where the caller left the field empty
const DEMO = { value: "royalblue", hint: "A hex code, rgb() or a colour's name." };

// The names without the library's prefix (--hx-*) are the component's own working values, not for callers.
const CSS = `
/* the box reads left to right on every page, as the code in it does: the chip stays beside the text it shows */
.ts-hex{--fl-left:calc(24px + 22px * var(--ts-size,1))}
.ts-hex .ts-box{cursor:text;direction:ltr}
.ts-hex.is-label-float.is-nolabel .ts-input{padding-top:0}
.ts-hex .ts-input{font-family:var(--ts-font-mono,ui-monospace,monospace);font-variant-ligatures:none;direction:ltr;text-align:start}
.ts-hex .ts-input[readonly]{cursor:default}
/* the chip: what the field holds now. A checker shows through a colour that is not solid, and stands for no colour */
.ts-hex__chip{position:relative;flex:none;width:calc(22px * var(--ts-size,1));height:calc(22px * var(--ts-size,1));overflow:hidden;
  border-radius:var(--ts-hex-field-chip-radius,min(var(--ts-radius-sm),30%));
  background:repeating-conic-gradient(color-mix(in srgb,var(--ts-ink) 16%,transparent) 0 25%,transparent 0 50%) 0 0/8px 8px}
.ts-hex__fill{position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--ts-hex-field-chip-line,color-mix(in srgb,var(--ts-ink) 16%,transparent))}
.ts-hex__chip,.ts-hex__fill{-webkit-print-color-adjust:exact;print-color-adjust:exact}
@media (max-width:640px),(pointer:coarse){.ts-hex .ts-input{font-size:16px}}
/* forced colours repaint everything; the chip has to stay the colour the field holds */
@media (forced-colors:active){.ts-hex__chip,.ts-hex__fill{forced-color-adjust:none}.ts-hex__chip{outline:1px solid CanvasText;outline-offset:-1px}}
`;
registerStyles("ts-hex-field", CSS);

const BARE = /^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const setRef = (ref, el) => { if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };

// What a text means: { hex: "" } for nothing, { hex } for a colour, { fault } for anything else. Before the page
// is live only the plain forms can be read (hex digits and rgb()); the rest wait for the browser.
function meaning(text, alpha, live) {
  let t = String(text ?? "").normalize("NFKC").trim();   // (full-width letters, as a keyboard left in another script types them)
  if (!t) return { hex: "" };
  if (BARE.test(t)) t = "#" + t;   // hex digits typed with no # in front
  const hit = readColour(t, live);
  if (!hit) return { fault: "invalid" };
  if (hit.rgba[3] < 255 && !alpha) return { fault: "solid" };
  return { hex: hit.hex };
}

/**
 * HexField — a text field for one colour. It takes hex digits with or without the #, three or six of them (four
 * or eight with `alpha`), a pasted rgb(), hsl() or oklch(), or a colour's name, and holds the colour as lowercase
 * hex. A chip in the field shows the colour the text means as it is typed.
 * The value changes when the field is left, on Enter, or when a colour is pasted whole, and only when the text is a colour (or is
 * emptied): half-typed text never reaches `onChange`, so an app that saves on change never saves a colour nobody
 * meant. `onPreview` hears each colour on the way. On leaving, the text is rewritten as the hex it means; text
 * that is not a colour stays, with a message, and a form around it is not sent. Escape puts the held colour back.
 * Signature: the chip follows the typing and dips when the colour held changes; the box shakes once when the text is
 * refused.
 * Controlled: pass `value` and set it in `onChange`. Uncontrolled: seed it with `defaultValue`.
 * The ref reaches the <input>; unknown props (aria-*, data-*, onKeyDown…) go to the <input> too.
 */
export const HexField = forwardRef(function HexField({
  label = "Colour",
  labelPlacement = "float",
  hint = "",
  value: valueProp,
  defaultValue = "",
  onChange,
  onPreview,
  onBlur,
  onFocus,
  alpha = false,
  disabled = false,
  readOnly = false,
  required = false,
  revealErrors = 0,
  messages,
  error: errorProp,
  maxWidth = 240,
  id,
  name,
  autoFocus = false,
  placeholder,
  demo = false,
  className,
  style,
  forceState,
  ...rest
}, ref) {
  const sheetTag = useFieldStyles();
  const sheetTag2 = useLabelStyles();
  const sheetTag3 = useStyles("ts-hex-field", CSS);
  const reduce = useReducedMotion();
  const ids = useFieldIds();
  const inputId = id || ids.input;
  const shake = useShake();
  const controls = useAnimationControls();
  const inputRef = useRef(null);
  const dip = useMotionValue(1);
  // the page is live once it has been laid out in a browser; until then a server and the browser read the same
  const [live, setLive] = useState(false);
  useIsoLayoutEffect(() => { setLive(true); }, []);
  const mean = (t) => meaning(t, alpha, live);

  const useDemo = demo && valueProp === undefined && !defaultValue;
  const seed = useDemo ? DEMO.value : defaultValue;
  const controlled = valueProp !== undefined;
  const [inner, setInner] = useState(() => meaning(seed, alpha, false).hex ?? "");
  const [typed, setText] = useState(() => { const first = controlled ? valueProp : seed; return meaning(first, alpha, false).hex ?? String(first ?? ""); });
  const text = forceState === "empty" ? "" : typed;
  const [touched, setTouched] = useState(false);
  const [focused, setFocused] = useState(false);
  // the colour the field holds: lowercase hex, or "" (also for a see-through colour once `alpha` is turned off)
  const held = mean(controlled ? valueProp : inner).hex ?? "";
  const now = mean(text);
  const shown = now.hex !== undefined ? now.hex : held;   // the chip: what the text means, else the colour held
  const say = usePhrases("hex-field", WORDS, messages);
  const shownHint = hint || (useDemo ? DEMO.hint : "");
  const [taken, setTaken] = useState(0);   // counts the times a colour was offered to the caller

  // a seed only the browser can read (a colour's name, oklch()) is taken up once the page is live
  useIsoLayoutEffect(() => {
    if (!live) return;
    const m = meaning(controlled ? valueProp : seed, alpha, true);
    if (m.hex === undefined) return;
    if (!controlled) setInner(m.hex);
    setText(m.hex);
  }, [live]); // eslint-disable-line

  // the colour changed from outside (a controlled parent, a reset): the text follows, unless it already means it.
  // When it changed because `alpha` did, the text stays and the field says why at once.
  const seen = useRef({ held, alpha });
  useEffect(() => {
    const was = seen.current;
    seen.current = { held, alpha };
    if (was.held === held) return;
    if (was.alpha !== alpha) { setTouched(!!now.fault); return; }
    if (now.hex !== held) setText(held);
  }, [held, alpha]); // eslint-disable-line
  // after a colour was offered: a controlling parent that kept its own gets its own shown again
  useEffect(() => { if (taken && now.hex !== held) setText(held); }, [taken]); // eslint-disable-line
  // the chip dips when the colour held changes (not for the first one, and not when it is emptied)
  const dipped = useRef(null);
  useEffect(() => {
    if (!live) return;
    if (dipped.current !== null && dipped.current !== held && held && !reduce) { dip.jump(0.9); animate(dip, 1, SNAPPY); }
    dipped.current = held;
  }, [held, live]); // eslint-disable-line

  const empty = !text.trim();
  const fault = now.fault ? say(now.fault) : required && empty ? say("required") : null;
  let error = errorProp || (touched ? fault : null);
  if (forceState === "error") error = error || say("invalid");
  const isDisabled = disabled || forceState === "disabled";
  const hasLabel = label !== "" && label != null;
  const above = labelPlacement === "above";
  const floated = !hasLabel || focused || text.length > 0 || forceState === "focus" || forceState === "error";
  const box = ["hover", "focus"].includes(forceState) ? forceState : undefined;

  // the text is a colour (or the field may be empty): it becomes the field's value, written as its hex
  const take = (hex) => {
    setText(hex);
    setTouched(false);   // a good value clears the slate: the next edit is not scolded until the field is left again
    if (hex !== held) { if (!controlled) setInner(hex); onChange?.(hex); }
    setTaken((n) => n + 1);
  };
  // onPreview hears what the text means each time that changes, however it changed: a key, Escape, a reset, a
  // parent that kept its own. Not for the first value.
  const pv = now.hex !== undefined ? now.hex : null;
  const previewed = useRef(undefined);
  useEffect(() => {
    if (!live) return;
    if (previewed.current !== undefined && previewed.current !== pv) onPreview?.(pv);
    previewed.current = pv;
  }, [pv, live]); // eslint-disable-line

  // text that is not a colour, and nothing where a colour is required, hold a form back with the words the field shows
  useEffect(() => { inputRef.current?.setCustomValidity?.(typeof fault === "string" ? fault : fault ? " " : ""); });

  // a form bumps revealErrors on every submit: mark the field touched and shake if anything is wrong
  useRevealErrors(revealErrors, () => {
    setTouched(true);
    if ((errorProp || fault) && shake.x) controls.start(shake);
  });
  // a new error from the caller shakes the box once
  useEffect(() => { if (errorProp && shake.x) controls.start(shake); }, [errorProp]); // eslint-disable-line

  // <form> reset: back to the first colour and untouched (a controlled caller hears it through onChange)
  const resetRef = useRef();
  resetRef.current = () => {
    const first = mean(seed).hex ?? "";
    setTouched(false);
    setText(first);
    if (held !== first) { if (!controlled) setInner(first); onChange?.(first); }
    setTaken((n) => n + 1);
  };
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const h = () => resetRef.current();
    form.addEventListener("reset", h);
    return () => form.removeEventListener("reset", h);
  }, []);

  const pasted = useRef(null);
  const change = (e) => {
    const t = e.target.value;
    const m = mean(t);
    // a pasted colour, in any form, is taken at once and rewritten as its hex, when it is the whole of the text;
    // typing, and a paste into text already there, wait until the field is left
    const whole = e.nativeEvent?.inputType === "insertFromPaste" && pasted.current != null && t.trim() === pasted.current.trim();
    pasted.current = null;
    if (m.hex && whole) return take(m.hex);
    setText(t);
    if (m.hex !== undefined) setTouched(false);   // the text is a colour again: nothing more is said until the field is left
  };
  const blur = (e) => {
    setFocused(false);
    setTouched(true);
    if (!fault) take(now.hex);
    else if (shake.x) controls.start(shake);
    onBlur?.(e);
  };
  const keyDown = (e) => {
    rest.onKeyDown?.(e);
    if (isComposing(e)) return;   // the Enter that confirms a conversion belongs to the input method
    if (e.defaultPrevented) return;
    if (e.key === "Enter" && !readOnly) {
      if (!fault) take(now.hex);   // (a form around the field is then sent with it)
      else { setTouched(true); if (shake.x) controls.start(shake); }
    }
    // Escape that puts the held colour back is used up: a dialog around the field stays open. With nothing to put
    // back it passes on.
    if (e.key === "Escape" && text !== held && !readOnly) { e.preventDefault(); e.stopPropagation(); setText(held); setTouched(false); }
  };

  const hasMsgRow = true;   // a rule that can fail always has its line, so nothing below moves when it speaks
  const describedBy = [hasMsgRow ? ids.msg : null, rest["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  // "above": the box is a plain div (a second <label> around the input would add to its name); a press on the
  // padding still puts the caret in the input
  const Box = above ? motion.div : motion.label;
  const boxProps = above
    ? { onMouseDown: (e) => { if (e.target !== inputRef.current && !isDisabled) { e.preventDefault(); inputRef.current?.focus(); } } }
    : { htmlFor: inputId };

  return (
    <>{sheetTag}{sheetTag2}{sheetTag3}<div
      className={"ts-field ts-hex" + (above ? " is-label-above" : " is-label-float") + (floated ? " is-float" : "") + (hasLabel ? "" : " is-nolabel") + (className ? " " + className : "")}
      data-empty={flag(!shown)}
      data-invalid={flag(!!error)}
      data-disabled={flag(isDisabled)}
      data-readonly={flag(readOnly)}
      style={{ maxWidth: maxWidth || undefined, ...style }}
    >
      {above && hasLabel && <FieldLabel placement="above" htmlFor={inputId} id={ids.label} required={required}>{label}</FieldLabel>}
      <Box {...boxProps} className={"ts-box" + (error ? " is-error" : "") + (isDisabled ? " is-disabled" : "")} data-force={box} animate={controls}>
        <motion.span className="ts-hex__chip" aria-hidden style={{ scale: dip }}>
          <span className="ts-hex__fill" style={shown ? { backgroundColor: shown } : undefined} />
        </motion.span>
        {!above && hasLabel && <FieldLabel placement="float" as="span" id={ids.label} up={floated} required={required}>{label}</FieldLabel>}
        <input
          maxLength={64}
          autoComplete="off"
          {...rest}
          ref={(el) => { inputRef.current = el; setRef(ref, el); }}
          id={inputId}
          className="ts-input"
          type="text"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          value={text}
          disabled={isDisabled}
          readOnly={readOnly}
          required={required}
          autoFocus={autoFocus}
          placeholder={placeholder && (above || floated) ? placeholder : undefined}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={blur}
          onChange={change}
          onPaste={(e) => { rest.onPaste?.(e); pasted.current = e.clipboardData?.getData("text") ?? null; }}
          onKeyDown={keyDown}
        />
        {name && <input type="hidden" name={name} form={rest.form} value={held} disabled={isDisabled} />}
      </Box>
      <FieldMessage id={ids.msg} hint={shownHint} error={error} />
    </div></>
  );
});
