"use client";
import { forwardRef, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { animate, frame } from "motion/react";
import { registerStyles, useStyles, useLocale, useReducedMotion, useDir, usePhrases, flag, typeVar, isComposing, useIsoLayoutEffect } from "../_shared/theme.jsx";
import { useFieldStyles, FieldLabel, FieldMessage } from "../_shared/field.jsx";
import { Icon } from "../_shared/icons.jsx";
import { SPRINGS } from "../_shared/track.js";
import { Popover } from "../popover/index.jsx";
import { DatePicker } from "../date-picker/index.jsx";
import { useMedia, TOUCH } from "../_shared/media.js";

// Every word the field writes or gives a screen reader, read through usePhrases("date-field", LABELS, labels): an
// app's `labels` first, then a Phrasebook on <Theme>, then this table. Dates, month names and ranges come from Intl in
// the Theme's locale (or `locale`); {number} is a count already written in that locale's digits. The calendar inside
// takes its own words from its own table.
const LABELS = {
  name: "Date",                       // the field's accessible name when it has no `label` and no `aria-label`
  day: "Day",                         // each part's name
  month: "Month",
  year: "Year",
  dayPlaceholder: "––",               // what an empty part shows (no letters: "dd/mm" would be English on every page)
  monthPlaceholder: "––",
  yearPlaceholder: "––––",
  empty: "Empty",                     // an empty part's value, as a screen reader says it
  openCalendar: "Open calendar",      // the button at the end of the box
  calendar: "Calendar",               // the calendar panel's name when the field has no label
  clear: "Clear date",                // the clear button (`clearable`)
  settled: { one: "{month} has {number} day.", other: "{month} has {number} days." },                // a day that came to rest; {month} is "February 2027"
  settledAnyYear: { one: "{month} has at most {number} day.", other: "{month} has at most {number} days." }, // the same with no year yet; {month} is "February"
  yearDigits: "Type the year with all four digits.",
  incomplete: "Enter a whole date.",
  required: "Enter a date.",
  between: "Choose a date from {start} to {end}.",
  from: "Choose {start} or later.",
  until: "Choose {end} or earlier.",
  unavailable: "{date} can't be chosen.",
  pasteRefused: "That doesn't read as a date, so nothing changed.",
};

// ── motion: the kit's named springs (track.js SPRINGS, from tokens.json), taken by name in this one place ─────────
const springOf = (name) => { const [stiffness, damping] = SPRINGS[name] ?? SPRINGS.snappy; return { type: "spring", stiffness, damping }; };

/* Promised variables (meta.json "styling") are read here with their default as the fallback, never declared: where the
   default changes by size it sits in a private variable (--df-…) set there, which the properties read. The box is the
   field family's .ts-box; this file's one-class rule for it comes after the family's sheet, so it wins at rest and the
   family's hover, focus and error rings still win in their states. */
const CSS = `
.ts-date-field{--df-h:var(--ts-date-field-height,48px);--df-fs:15px;--df-b:32px;position:relative;box-sizing:border-box;max-width:380px}
.ts-date-field[data-size=sm]{--df-h:var(--ts-date-field-height,34px);--df-fs:${typeVar("body", "size")};--df-b:26px}
.ts-date-field[data-size=lg]{--df-h:var(--ts-date-field-height,52px);--df-fs:${typeVar("lead", "size")};--df-b:36px}
.ts-date-field__box{box-sizing:border-box;min-height:calc(var(--df-h) * var(--ts-size,1));gap:2px;padding:0;padding-inline:9px 7px;cursor:text;
  background:var(--ts-date-field-fill,var(--ts-surface));box-shadow:inset 0 0 0 1px var(--ts-date-field-line,var(--ts-line));border-radius:var(--ts-date-field-radius,var(--ts-radius-md))}
.ts-date-field__segs{display:flex;align-items:center;flex:1;min-width:0;font-size:calc(var(--df-fs) * var(--ts-size,1));line-height:1.3;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--ts-ink)}
.ts-date-field__seg{position:relative;display:inline-grid;align-items:center;justify-items:start;padding:3px 4px;border-radius:calc(var(--ts-radius-sm) - 2px);outline:none;caret-color:transparent;
  cursor:text;-webkit-tap-highlight-color:transparent}
.ts-date-field__seg > *{grid-area:1/1}
.ts-date-field__in{display:inline-grid;justify-items:start;user-select:none;-webkit-user-select:none}
.ts-date-field__in > *{grid-area:1/1}
.ts-date-field__sizer{visibility:hidden}
.ts-date-field__face{display:inline-flex;height:1.3em;overflow:clip}
.ts-date-field__seg[data-segment=day] .ts-date-field__face,.ts-date-field__seg[data-segment=year] .ts-date-field__face,.ts-date-field__face.is-numeric{direction:ltr}
.ts-date-field__col{display:inline-grid;justify-items:stretch;height:1.3em}
.ts-date-field__col > *{grid-area:1/1}
.ts-date-field__glyph{display:block;height:1.3em;text-align:center}
.ts-date-field__seg.is-empty .ts-date-field__face{color:var(--ts-date-field-placeholder-ink,var(--ts-ink2))}
.ts-date-field__seg:focus,.ts-date-field__seg.is-forced{background:var(--ts-date-field-segment-fill,var(--ts-accent));color:var(--ts-date-field-segment-ink,var(--ts-accent-ink))}
.ts-date-field__seg:focus.is-empty .ts-date-field__face,.ts-date-field__seg.is-forced.is-empty .ts-date-field__face{color:var(--ts-date-field-segment-ink,var(--ts-accent-ink))}
.ts-date-field__seg[aria-readonly=true]{cursor:default}
.ts-date-field__sep{color:var(--ts-ink2);white-space:pre;padding:0 1px;user-select:none;-webkit-user-select:none}
.ts-date-field__end{display:flex;align-items:center;gap:2px;margin-inline-start:auto}
.ts-date-field__btn{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;width:var(--df-b);height:var(--df-b);border-radius:var(--ts-radius-sm);color:var(--ts-ink2);cursor:pointer;-webkit-tap-highlight-color:transparent}
.ts-date-field__btn:hover,.ts-date-field__btn[data-open]{color:var(--ts-ink);background:var(--ts-surface2)}
.ts-date-field__btn:focus-visible{outline:2px solid var(--ts-focus);outline-offset:1px}
.ts-date-field__btn:disabled{cursor:default}
.ts-date-field__proxy{position:absolute;left:50%;bottom:0;width:1px;height:1px;padding:0;margin:0;border:0;opacity:0;pointer-events:none}
@media (max-width:640px),(pointer:coarse){
  .ts-date-field[data-size]{--df-h:var(--ts-date-field-height,52px);--df-b:44px}
  .ts-date-field[data-size=sm]{--df-h:var(--ts-date-field-height,44px)}
  .ts-date-field__box{padding-inline:4px 4px}
  .ts-date-field__segs{font-size:16px}
  .ts-date-field__seg{min-width:44px;min-height:44px;box-sizing:border-box;justify-items:center;padding:0 9px}
  .ts-date-field__end{gap:0}
}
/* the calendar in the popover: the popover is its card, so the calendar gives up its own padding and edge (one card,
   not a card inside a card), and on a small screen its days come to 44px wide. The class is written twice so the rule
   wins over the calendar's own, whichever of the two sheets comes last */
.ts-date-field__cal.ts-date-field__cal{padding:0;box-shadow:none}
.ts-date-field-demo{box-sizing:border-box;display:flex;flex-direction:column;gap:18px;width:100%;max-width:440px;padding:22px 22px 18px;border-radius:var(--ts-radius-lg);
  background:var(--ts-surface);box-shadow:0 0 0 1px var(--ts-line);font-family:var(--ts-font);color:var(--ts-ink)}
.ts-date-field-demo .ts-date-field{max-width:none}
.ts-date-field-demo__title{margin:0;font-size:${typeVar("h6", "size")};font-weight:${typeVar("h6", "weight")};letter-spacing:${typeVar("h6", "tracking")};line-height:${typeVar("h6", "leading")}}
.ts-date-field-demo__sub{margin:4px 0 0;font-size:${typeVar("small", "size")};line-height:${typeVar("small", "leading")};color:var(--ts-ink2)}
.ts-date-field-demo__sum{margin:0;padding-top:12px;border-top:1px solid var(--ts-line);font-size:${typeVar("small", "size")};line-height:${typeVar("small", "leading")};color:var(--ts-ink2);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-date-field-demo__sum b{font-weight:600;color:var(--ts-ink)}
@media (max-width:640px){.ts-date-field-demo{padding:18px 16px 14px;gap:14px}}
`;
registerStyles("ts-date-field", CSS);

// ── dates as plain numbers: { d, m, y, yl } (yl: how many year digits are in; 4 when the year is whole) ────────────
const EMPTY = { d: null, m: null, y: null, yl: 0 };
const pad = (n, w) => String(n).padStart(w, "0");
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** days in month m (1-12); with no year, February counts 29 (the most it can have) */
const daysIn = (m, y) => (m === 2 ? (y == null || leap(y) ? 29 : 28) : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]);
const utc = (y, m, d) => { const t = new Date(Date.UTC(2000, m - 1, d)); t.setUTCFullYear(y); return t; };
const local = (y, m, d) => { const t = new Date(2000, m - 1, d); t.setFullYear(y); return t; };
/** "YYYY-MM-DD" (or a valid Date) that names a real day -> { y, m, d }; anything else -> null */
function readDate(v) {
  if (v instanceof Date) return isNaN(v) ? null : { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate() };
  if (typeof v !== "string") return null;
  const x = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!x) return null;
  const y = +x[1], m = +x[2], d = +x[3];
  return y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(m, y) ? { y, m, d } : null;
}
const partsOf = (v) => { const r = readDate(v); return r ? { ...r, yl: 4 } : EMPTY; };
const whole = (p) => p.d >= 1 && p.m >= 1 && p.yl === 4 && p.y >= 1 && p.d <= daysIn(p.m, p.y);
const isoOf = (p) => (whole(p) ? `${pad(p.y, 4)}-${pad(p.m, 2)}-${pad(p.d, 2)}` : null);
const normIso = (v) => { const r = readDate(v); return r ? `${pad(r.y, 4)}-${pad(r.m, 2)}-${pad(r.d, 2)}` : null; };
const filled = (p) => p.d != null || p.m != null || p.y != null;

// digits from any of the common scripts (Latin, Arabic-Indic, Persian, Devanagari, Bengali, full width) -> 0-9
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];
const digitOf = (ch) => { const c = ch.codePointAt(0); for (const z of ZEROS) if (c >= z && c <= z + 9) return c - z; return -1; };
const latinDigits = (s) => Array.from(s, (ch) => { const n = digitOf(ch); return n >= 0 ? String(n) : ch; }).join("");
const MARKS = /[‎‏؜‪-‮⁦-⁩]/g;   // direction marks Intl puts in right-to-left dates
const SEPARATORS = new Set(["/", ".", "-", " ", ",", "、"]);

/** The parts in the locale's order, with its separators, from Intl: [{ kind }, { lit }], plus month names and the
 *  digits it writes. Built in UTC on a fixed day, so a server and a browser get the same answer. */
function layoutOf(loc, month) {
  const opts = (mo) => ({ year: "numeric", month: mo, day: "2-digit", calendar: "gregory", timeZone: "UTC" });
  let dtf;
  try { dtf = new Intl.DateTimeFormat(loc, opts(month === "short" ? "short" : "2-digit")); } catch { dtf = new Intl.DateTimeFormat("en-US", opts(month === "short" ? "short" : "2-digit")); }
  const items = [];
  for (const p of dtf.formatToParts(utc(2027, 3, 12))) {
    if (p.type === "day" || p.type === "month" || p.type === "year") { if (!items.some((it) => it.kind === p.type)) items.push({ kind: p.type }); }
    else if (p.type === "literal") { const last = items[items.length - 1]; if (last && last.lit != null) last.lit += p.value; else items.push({ lit: p.value }); }
  }
  if (!["day", "month", "year"].every((k) => items.some((it) => it.kind === k))) return layoutOf("en-US", month);
  const ro = dtf.resolvedOptions();
  const ns = ro.numberingSystem || "latn";
  const nf = (w) => { try { return new Intl.NumberFormat(ro.locale, { minimumIntegerDigits: w, useGrouping: false, numberingSystem: ns }); } catch { return new Intl.NumberFormat("en-US", { minimumIntegerDigits: w, useGrouping: false }); } };
  const names = month === "short" ? Array.from({ length: 12 }, (_, i) => dtf.formatToParts(utc(2027, i + 1, 12)).find((p) => p.type === "month")?.value ?? String(i + 1)) : null;
  // the numeric order (what a pasted date in the locale's own form follows), the same in both month styles
  const kinds = items.filter((it) => it.kind).map((it) => it.kind);
  const seps = new Set(SEPARATORS);
  for (const it of items) if (it.lit) for (const ch of it.lit.replace(MARKS, "").trim()) seps.add(ch);
  const zero = nf(1).format(0);
  return { items, kinds, names, nf1: nf(1), nf2: nf(2), nf4: nf(4), digits: Array.from({ length: 10 }, (_, i) => nf(1).format(i)), zero, seps, locale: ro.locale };
}

/**
 * DateField — a date someone types, part by part, in the order their language writes it (day, month, year, or year
 * first, or month first), with the kit's Date Picker one press away in a Popover for a date they need to find.
 * The idea: a date never jumps. Each part is a spinbutton whose digits roll in the direction of the step; a picked
 * or pasted date rolls every part that changes, together, once; an impossible day (31 typed, then February) is left
 * as typed until the field is left or the year is whole, then rolls down to the month's last day and one line says
 * why. Typing lands without a roll; nothing beside a part moves when a digit or a month name changes width.
 * Value: an ISO "YYYY-MM-DD" string or null (`value` / `defaultValue` / `onChange(value, { segment, how })`).
 * The ref goes to the root.
 */
export const DateField = forwardRef(function DateField({
  value,
  defaultValue,
  onChange,
  label = "Date",
  hint = "",
  error,
  invalid = false,
  min,
  max,
  isDateDisabled,
  month = "numeric",
  locale,
  calendar = true,
  clearable = false,
  required = false,
  disabled = false,
  readOnly = false,
  size = "md",
  weekStartsOn = 1,
  name,
  labels,
  spring = "snappy",
  demo = false,
  forceState,
  className,
  style,
  ...rest
}, ref) {
  if (demo) return <DateFieldDemo ref={ref} {...{ size, month, spring, labels, weekStartsOn, locale, forceState, className, style, rest }} />;
  return <DateFieldCore ref={ref} {...{ value, defaultValue, onChange, label, hint, error, invalid, min, max, isDateDisabled, month, locale, calendar, clearable, required, disabled, readOnly, size, weekStartsOn, name, labels, spring, forceState, className, style, rest }} />;
});

const DateFieldCore = forwardRef(function DateFieldCore({
  value, defaultValue, onChange, label, hint, error, invalid, min, max, isDateDisabled, month, locale, calendar, clearable, required, disabled, readOnly, size,
  weekStartsOn, name, labels, spring, forceState, className, style, rest,
}, ref) {
  const sheetTag = useFieldStyles();
  const sheetTag2 = useStyles("ts-date-field", CSS);
  const reduce = useReducedMotion();
  const say = usePhrases("date-field", LABELS, labels);
  const loc = useLocale(locale);
  const themeDir = useDir();
  // the popover's width: the calendar's seven 40px days and the popover's own padding; wider on a small or touch
  // screen, so that seven 44px days fit (the same query the calendar's own touch layout answers to)
  const touch = useMedia(TOUCH);
  const uid = useId();
  const labelId = uid + "l", msgId = uid + "m";
  const { "aria-label": ariaLabel, onFocus: restFocus, onBlur: restBlur, ...restOther } = rest;

  const L = useMemo(() => layoutOf(loc, month), [loc, month]);
  const short = !!L.names;
  const segKinds = L.kinds;

  // ── the value: the parts are always the field's own; a controlled `value` that changes from outside replaces them
  const controlled = value !== undefined;
  const [parts, setParts] = useState(() => partsOf(controlled ? value : defaultValue));
  const [rep, setRep] = useState(() => isoOf(partsOf(controlled ? value : defaultValue)));   // the value last reported (or taken from props)
  const [seen, setSeen] = useState(value);
  const [dirs, setDirs] = useState({ day: 0, month: 0, year: 0 });
  const [note, setNote] = useState(null);       // a line that says what just happened: { key, ...numbers }
  const [left, setLeft] = useState(false);      // the reader has left the field once: unfinished dates may say so
  const [missing, setMissing] = useState(false); // a submit found it empty while required
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState(null);     // read on press, never while rendering
  const [view, setView] = useState(null);       // the month the calendar shows
  const [seenDisabled, setSeenDisabled] = useState(disabled);
  const painted = useRef(false);
  const live = useRef({});
  const buf = useRef({ i: -1, t: "", letters: "" });

  const inert = disabled || forceState === "disabled";
  const editable = !inert && !readOnly;
  const rollsFor = (from, to, sign) => {
    const out = { day: 0, month: 0, year: 0 };
    if (reduce || !painted.current) return out;
    for (const k of ["day", "month", "year"]) {
      const a = k === "day" ? from.d : k === "month" ? from.m : from.y, b = k === "day" ? to.d : k === "month" ? to.m : to.y;
      if (a === b) continue;
      out[k] = sign ?? (a == null || b == null ? 1 : Math.sign(b - a));
    }
    return out;
  };

  // a `value` from outside (not the one this field just reported) replaces whatever is half typed, without onChange
  // (Object.is, not !==: a `value` of NaN is unequal to itself, and this would then run on every render without end)
  if (controlled && !Object.is(value, seen)) {
    setSeen(value);
    const iso = normIso(value);
    if (iso !== rep) {
      const next = partsOf(value);
      buf.current = { i: -1, t: "", letters: "" };   // digits half typed belong to the date that was replaced
      setRep(iso); setParts(next); setDirs(rollsFor(parts, next)); setNote(null); setMissing(false);
    }
  }
  // turning disabled drops a half-typed date back to the value it holds
  if (disabled !== seenDisabled) {
    setSeenDisabled(disabled);
    if (disabled) { const next = partsOf(controlled ? value : rep); setParts(next); setDirs({ day: 0, month: 0, year: 0 }); setNote(null); }
  }
  // bounds, locale or month style changing under half-typed digits: the next digit starts the part afresh. (A `value`
  // that is only this field's own report coming back must not do this: it would eat the digit being typed.)
  useEffect(() => { buf.current = { i: -1, t: "", letters: "" }; }, [min, max, disabled, loc, month]);
  useEffect(() => { const id = requestAnimationFrame(() => { painted.current = true; }); return () => cancelAnimationFrame(id); }, []);

  // ── bounds ──
  const minIso = normIso(min), maxIso = normIso(max);
  const minY = minIso ? +minIso.slice(0, 4) : 1, maxY = maxIso ? +maxIso.slice(0, 4) : 9999;

  // ── formatting (Intl, the field's locale) ──
  const fmt = useMemo(() => {
    const make = (o) => { try { return new Intl.DateTimeFormat(loc, { ...o, calendar: "gregory", timeZone: "UTC" }); } catch { return new Intl.DateTimeFormat("en-US", { ...o, timeZone: "UTC" }); } };
    const f = { long: make({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), date: make({ day: "numeric", month: "long", year: "numeric" }), my: make({ month: "long", year: "numeric" }), m: make({ month: "long" }) };
    const out = (kind, y, m, d = 1) => f[kind].format(utc(y, m, d));
    // a range written once: what both ends share is said once ("1 March to 30 April 2027"), as Intl splits it
    out.range = (a, b) => {
      try {
        let s = "", e = "", at = "lead";
        for (const p of f.date.formatRangeToParts(utc(a.y, a.m, a.d), utc(b.y, b.m, b.d))) {
          if (p.source === "startRange") { s += p.value; at = "start"; } else if (p.source === "endRange") { e += p.value; at = "end"; } else if (at === "lead") s += p.value; else if (at === "end") e += p.value;
        }
        if (s.trim() && e.trim()) return [s.trim(), e.trim()];
      } catch { /* an engine without formatRangeToParts writes both in full */ }
      return [out("date", a.y, a.m, a.d), out("date", b.y, b.m, b.d)];
    };
    return out;
  }, [loc]);

  // ── what shows ──
  const scene = forceState === "empty" ? EMPTY : parts;
  const iso = isoOf(scene);
  const textOf = (kind, p) => {
    if (kind === "day") return p.d == null ? say("dayPlaceholder") : L.nf2.format(p.d);
    if (kind === "month") return p.m == null ? say("monthPlaceholder") : short && p.m >= 1 ? L.names[p.m - 1] : L.nf2.format(p.m);
    if (p.y == null) return say("yearPlaceholder");
    if (p.yl >= 4) return L.nf4.format(p.y);
    const ph = Array.from(String(say("yearPlaceholder")));
    return ph.slice(0, Math.max(0, ph.length - p.yl)).join("") + new Intl.NumberFormat(L.locale, { minimumIntegerDigits: p.yl, useGrouping: false, numberingSystem: L.nf1.resolvedOptions().numberingSystem }).format(p.y);
  };
  const valueOf = (kind, p) => (kind === "day" ? p.d : kind === "month" ? p.m : p.y);
  const rangeOf = (kind, p) => (kind === "day" ? [1, p.m >= 1 ? daysIn(p.m, p.yl === 4 && p.y >= 1 ? p.y : null) : 31] : kind === "month" ? [1, 12] : [minY, maxY]);

  // the lines under the box: the app's error, then the field's own, then a note of what just happened, then the hint
  const outOfRange = iso && ((minIso && iso < minIso) || (maxIso && iso > maxIso));
  const off = iso && !outOfRange && typeof isDateDisabled === "function" && !!isDateDisabled(local(scene.y, scene.m, scene.d), iso);
  const dateText = (s) => { const r = readDate(s); return r ? fmt("date", r.y, r.m, r.d) : ""; };
  let builtIn = null;
  const both = minIso && maxIso && readDate(minIso) && readDate(maxIso) ? fmt.range(readDate(minIso), readDate(maxIso)) : null;
  if (outOfRange) builtIn = both ? say("between", { start: both[0], end: both[1] }) : minIso ? say("from", { start: dateText(minIso) }) : say("until", { end: dateText(maxIso) });
  else if (off) builtIn = say("unavailable", { date: fmt("date", scene.y, scene.m, scene.d) });
  else if (missing && !iso) builtIn = say("required");
  // the reminders about an unfinished date wait while a note says what just happened (a day that came to rest is
  // never silent); the next change takes the note away and they come back if they are still true
  else if (left && !note && scene.y != null && scene.yl < 4) builtIn = say("yearDigits");
  else if (left && !note && filled(scene) && !iso) builtIn = say("incomplete");
  if (forceState === "error" && !error && !builtIn) builtIn = !filled(scene) ? say("required") : iso ? say("unavailable", { date: fmt("date", scene.y, scene.m, scene.d) }) : say("incomplete");
  const shownError = (typeof error === "string" && error) || builtIn || "";
  const marked = !!shownError || !!invalid || (error != null && error !== false && error !== "");
  const noteText = note ? (note.key === "settled" ? say("settled", { count: note.n, number: L.nf1.format(note.n), month: fmt("my", note.y, note.m) }) : note.key === "settledAnyYear" ? say("settledAnyYear", { count: note.n, number: L.nf1.format(note.n), month: fmt("m", 2000, note.m) }) : say(note.key)) : "";

  // ── direction: the Theme's, else the page's once mounted ──
  const rootRef = useRef(null);
  const [cssDir, setCssDir] = useState(null);
  useIsoLayoutEffect(() => { if (themeDir || !rootRef.current) return; const d = getComputedStyle(rootRef.current).direction === "rtl" ? "rtl" : null; if (d !== cssDir) setCssDir(d); });
  const rtl = (themeDir ?? cssDir) === "rtl";

  // ── changes ──
  const segRefs = useRef([]);
  const btnRef = useRef(null);
  const boxRef = useRef(null);     // the calendar hangs from the box, not from the small button inside it
  const panelRef = useRef(null);
  const proxyRef = useRef(null);
  const focusSeg = (i) => { const el = segRefs.current[i]; if (el) el.focus({ preventScroll: true }); };
  const report = (next, detail) => {
    const v = isoOf(next);
    if (v === live.current.rep) return;
    live.current.rep = v;
    setRep(v);
    onChange?.(v, detail);
  };
  live.current.rep = live.current.rep === undefined ? rep : live.current.rep;
  if (live.current.repSeen !== rep) { live.current.repSeen = rep; live.current.rep = rep; }
  /** a change the reader made: the parts, which way each part rolls (0: lands at once), the detail for onChange */
  const commit = (next, detail, roll, keepNote) => {
    live.current.parts = next;
    setParts(next);
    setDirs(roll ?? { day: 0, month: 0, year: 0 });
    if (!keepNote) setNote(null);
    if (whole(next)) setMissing(false);
    if (live.current.open && next.m >= 1 && next.yl === 4 && next.y >= 1) setView(`${pad(next.y, 4)}-${pad(next.m, 2)}-01`);
    report(next, detail);
  };
  live.current.parts = parts;
  live.current.open = open;

  /** a day past its month's end comes to rest on the last day once the year is known or the field is left */
  const settle = (p) => {
    if (!(p.d >= 1 && p.m >= 1)) return null;
    const yk = p.yl === 4 && p.y >= 1;
    const last = daysIn(p.m, yk ? p.y : null);
    if (p.d <= last) return null;
    return { p: { ...p, d: last }, note: yk ? { key: "settled", n: last, m: p.m, y: p.y } : { key: "settledAnyYear", n: last, m: p.m } };
  };
  const commitSettling = (next, detail, roll) => {
    const s = settle(next);
    if (!s) { commit(next, detail, roll); return; }
    const r = roll ?? { day: 0, month: 0, year: 0 };
    commit(s.p, { segment: "day", how: "settled" }, { ...r, day: reduce || !painted.current ? 0 : -1 }, true);
    setNote(s.note);
  };

  const leave = () => {
    buf.current = { i: -1, t: "", letters: "" };
    let p = live.current.parts;
    const tidy = { ...p, d: p.d === 0 ? null : p.d, m: p.m === 0 ? null : p.m, y: p.y === 0 && p.yl === 4 ? null : p.y, yl: p.y === 0 && p.yl === 4 ? 0 : p.yl };
    if (tidy.d !== p.d || tidy.m !== p.m || tidy.y !== p.y) { p = tidy; commit(p, { segment: "all", how: "typed" }, null, true); }
    const s = settle(p);
    if (s) { commit(s.p, { segment: "day", how: "settled" }, { day: reduce ? 0 : -1, month: 0, year: 0 }, true); setNote(s.note); }
    setLeft(true);
  };
  const inside = (el) => !!el && (rootRef.current?.contains(el) || panelRef.current?.contains(el));
  const onRootBlur = (e) => { restBlur?.(e); if (!inside(e.relatedTarget)) leave(); };

  // ── keys ──
  const kindAt = (i) => segKinds[i];
  // moving on by itself: the part after is entered with `auto`, so a separator typed next ("3/") is taken as done
  const goOn = (i) => { buf.current = { i: i + 1, t: "", letters: "", auto: true }; focusSeg(i + 1); };
  const typeDigit = (i, n) => {
    const kind = kindAt(i), p = live.current.parts, b = buf.current;
    if (b.i !== i) { b.i = i; b.t = ""; b.letters = ""; }
    b.letters = ""; b.auto = false;
    let next, onward = false;
    if (kind === "year") {
      let t = b.t + n;
      if (t.length > 4) t = String(n);
      b.t = t;
      next = { ...p, y: +t, yl: t.length };
      onward = t.length === 4;
      if (onward) { b.t = ""; commitSettling(next, { segment: "year", how: "typed" }); if (i < segKinds.length - 1) goOn(i); return; }
    } else {
      const top = kind === "day" ? 31 : 12;
      let t = b.t + n;
      if (t.length > 2 || +t > top) t = String(n);
      b.t = t;
      const v = +t;
      next = kind === "day" ? { ...p, d: v } : { ...p, m: v };
      onward = t.length === 2 || v * 10 > top;
    }
    commit(next, { segment: kind, how: "typed" });
    if (onward) { b.t = ""; if (i < segKinds.length - 1) goOn(i); }
  };
  const typeLetter = (i, ch) => {
    const b = buf.current;
    if (b.i !== i) { b.i = i; b.t = ""; b.letters = ""; }
    const norm = (s) => s.toLocaleLowerCase(L.locale).replace(/[.\s]/g, "");
    const find = (q) => L.names.map((nm, k) => [norm(nm), k]).filter(([nm]) => nm.startsWith(q));
    let q = norm(b.letters + ch), hits = find(q);
    if (!hits.length) { q = norm(ch); hits = find(q); }
    if (!hits.length) return;
    b.letters = q; b.t = ""; b.auto = false;
    commit({ ...live.current.parts, m: hits[0][1] + 1 }, { segment: "month", how: "typed" });
    if (hits.length === 1) { b.letters = ""; if (i < segKinds.length - 1) goOn(i); }
  };
  const step = (i, delta, repeat, to) => {
    const kind = kindAt(i), p = live.current.parts;
    buf.current = { i, t: "", letters: "" };
    const [lo, hi] = rangeOf(kind, p);
    const cur = valueOf(kind, p);
    let v;
    if (to != null) v = to;
    else if (cur == null || cur === 0) v = kind === "year" ? Math.min(hi, Math.max(lo, new Date().getFullYear())) : delta > 0 ? lo : hi;
    else { const span = hi - lo + 1, c = Math.min(hi, Math.max(lo, cur)); v = lo + ((((c - lo + delta) % span) + span) % span); }
    const next = kind === "day" ? { ...p, d: v } : kind === "month" ? { ...p, m: v } : { ...p, y: v, yl: 4 };
    const sign = to != null ? (cur == null ? 1 : Math.sign(v - cur) || 0) : Math.sign(delta);
    const roll = { day: 0, month: 0, year: 0 };
    if (!repeat && !reduce && painted.current && v !== cur) roll[kind] = sign || 1;
    if (kind === "year") commitSettling(next, { segment: kind, how: "stepped" }, roll);
    else commit(next, { segment: kind, how: "stepped" }, roll);
  };
  const erase = (i, back) => {
    const kind = kindAt(i), p = live.current.parts;
    buf.current = { i, t: "", letters: "" };
    if (valueOf(kind, p) == null) { if (back && i > 0) focusSeg(i - 1); return; }
    const next = kind === "day" ? { ...p, d: null } : kind === "month" ? { ...p, m: null } : { ...p, y: null, yl: 0 };
    commit(next, { segment: kind, how: "cleared" });
  };
  const onward = (i) => {
    const b = buf.current;
    if (b.i === i && b.auto) { b.auto = false; return; }   // the part already moved on by itself
    b.t = ""; b.letters = ""; b.auto = false;
    if (i < segKinds.length - 1) focusSeg(i + 1);
  };
  const submit = () => { const f = proxyRef.current?.form; if (f) { if (typeof f.requestSubmit === "function") f.requestSubmit(); else f.submit(); } };
  const onKey = (e, i) => {
    if (isComposing(e)) return;
    if (inert || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === "Tab" || k === "Shift" || k === "Escape") return;
    const fwd = rtl ? -1 : 1;
    if (k === "ArrowRight" || k === "ArrowLeft") {
      e.preventDefault();
      const j = i + (k === "ArrowRight" ? fwd : -fwd);
      if (j >= 0 && j < segKinds.length) focusSeg(j);
      return;
    }
    if (k === "Enter") { e.preventDefault(); submit(); return; }
    if (!editable) { if (k.length === 1 || k === "Backspace" || k === "Delete") e.preventDefault(); return; }
    const kind = kindAt(i);
    const big = kind === "day" ? 7 : kind === "month" ? 3 : 10;
    const p = live.current.parts;
    switch (k) {
      case "ArrowUp": e.preventDefault(); step(i, 1, e.repeat); return;
      case "ArrowDown": e.preventDefault(); step(i, -1, e.repeat); return;
      case "PageUp": e.preventDefault(); step(i, big, e.repeat); return;
      case "PageDown": e.preventDefault(); step(i, -big, e.repeat); return;
      case "Home": e.preventDefault(); step(i, 0, false, rangeOf(kind, p)[0]); return;
      case "End": e.preventDefault(); step(i, 0, false, rangeOf(kind, p)[1]); return;
      case "Backspace": e.preventDefault(); erase(i, true); return;
      case "Delete": e.preventDefault(); erase(i, false); return;
      default: break;
    }
    if (k.length !== 1 && Array.from(k).length !== 1) return;
    e.preventDefault();   // the part is editable only so a phone shows its keyboard: nothing is ever written into it
    handleChar(i, k);
  };
  const handleChar = (i, ch) => {
    const n = digitOf(ch);
    if (n >= 0) { typeDigit(i, n); return; }
    if (L.seps.has(ch)) { onward(i); return; }
    if (short && kindAt(i) === "month" && /\p{L}/u.test(ch)) typeLetter(i, ch);
  };
  // phones send their keys as input (keyCode 229, key "Unidentified"): read them here and write nothing
  live.current.handleChar = handleChar;
  live.current.erase = erase;
  live.current.editable = editable;
  useEffect(() => {
    const els = segRefs.current.slice(0, segKinds.length);
    const offs = els.map((el, i) => {
      if (!el) return null;
      const onBefore = (e) => {
        const t = e.inputType || "";
        if (t === "insertCompositionText") return;   // an input method is composing: its text is read when it ends
        e.preventDefault();
        if (!live.current.editable) return;
        if (t.startsWith("delete")) { live.current.erase(i, t === "deleteContentBackward"); return; }
        for (const ch of Array.from(latinDigits(e.data || ""))) live.current.handleChar(i, ch);
      };
      const onEnd = (e) => {
        // an input method writes its text into the part: take the text out again (it is not React's) and read it
        for (const node of [...el.childNodes]) if (node.nodeType === 3) node.remove();
        if (!live.current.editable) return;
        for (const ch of Array.from(latinDigits(e.data || ""))) live.current.handleChar(i, ch);
      };
      el.addEventListener("beforeinput", onBefore);
      el.addEventListener("compositionend", onEnd);
      return () => { el.removeEventListener("beforeinput", onBefore); el.removeEventListener("compositionend", onEnd); };
    });
    return () => offs.forEach((f) => f?.());
  }, [segKinds.join()]);

  // ── paste and copy ──
  const shownText = (p) => L.items.map((it) => (it.kind ? textOf(it.kind, p) : it.lit)).join("");
  const onCopy = (e) => {
    if (!segRefs.current.includes(document.activeElement)) return;
    e.preventDefault();
    e.clipboardData?.setData("text/plain", shownText(live.current.parts));
  };
  const readPaste = (text) => {
    const t = latinDigits(String(text ?? "")).replace(MARKS, "").trim();
    let y, m, d;
    const isoM = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoM) { y = +isoM[1]; m = +isoM[2]; d = +isoM[3]; }
    else {
      const nums = t.match(/\d+/g);
      if (!nums || nums.length !== 3) return null;
      const rest2 = t.replace(/\d+/g, "");
      for (const ch of rest2) if (!L.seps.has(ch)) return null;
      const at = Object.fromEntries(segKinds.map((k, j) => [k, nums[j]]));
      if (at.year.length !== 4) return null;   // a two-digit year is not guessed
      y = +at.year; m = +at.month; d = +at.day;
    }
    return y >= 1 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(m, y) ? { y, m, d, yl: 4 } : null;
  };
  const onPaste = (e) => {
    if (!segRefs.current.includes(document.activeElement)) return;
    e.preventDefault();
    if (!editable) return;
    const got = readPaste(e.clipboardData?.getData("text/plain") ?? e.clipboardData?.getData("text"));
    buf.current = { i: -1, t: "", letters: "" };
    if (!got) { setNote({ key: "pasteRefused" }); return; }
    const p = live.current.parts;
    commit(got, { segment: "all", how: "pasted" }, rollsFor(p, got));
  };

  // ── calendar and clear ──
  const onOpenChange = (v) => {
    if (v) {
      const now = new Date();
      const t = `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
      const p = live.current.parts;
      setToday(t);
      setView(p.m >= 1 && p.yl === 4 && p.y >= 1 ? `${pad(p.y, 4)}-${pad(p.m, 2)}-01` : t.slice(0, 8) + "01");
    }
    live.current.open = v;
    setOpen(v);
  };
  const onPick = (_next, isoPair) => {
    const got = readDate(isoPair?.start);
    const p = live.current.parts;
    buf.current = { i: -1, t: "", letters: "" };
    if (!got) { commit(EMPTY, { segment: "all", how: "cleared" }); return; }
    const next = { ...got, yl: 4 };
    // where focus goes is decided now, at the press: back on the button, before the panel closes
    btnRef.current?.focus({ preventScroll: true });
    commit(next, { segment: "all", how: "picked" }, rollsFor(p, next));
    onOpenChange(false);
  };
  const onClear = () => {
    focusSeg(0);   // the button goes away as it is pressed: focus moves now to the part the next key will fill
    buf.current = { i: -1, t: "", letters: "" };
    commit(EMPTY, { segment: "all", how: "cleared" });
    setLeft(false);
  };

  // ── forms: a hidden input carries the value, a stand-in carries `required`, a reset brings back the default ──
  const formIso = controlled ? normIso(value) : rep;
  live.current.reset = () => {
    const next = partsOf(defaultValue);
    buf.current = { i: -1, t: "", letters: "" };
    setMissing(false); setLeft(false); setNote(null);
    live.current.parts = next;
    setParts(next); setDirs({ day: 0, month: 0, year: 0 });
    report(next, { segment: "all", how: "reset" });
  };
  useEffect(() => {
    const form = proxyRef.current?.form;
    if (!form) return;
    const h = () => live.current.reset();
    form.addEventListener("reset", h);
    return () => form.removeEventListener("reset", h);
  }, []);   // once: a listener re-added mid-dispatch never runs

  const setRoot = useCallback((el) => { rootRef.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; }, [ref]);
  const isOpen = calendar && !inert && !readOnly && (open || forceState === "open");
  const empty = !filled(scene);
  const hasLabel = label !== "" && label != null;
  const ariaVal = (kind, p) => {
    if (whole(p)) return fmt("long", p.y, p.m, p.d);
    const v = valueOf(kind, p);
    if (v == null || v === 0) return say("empty");
    if (kind === "month") return fmt("m", 2000, Math.min(12, v));
    return L.nf1.format(v);
  };

  return (
    <>{sheetTag}{sheetTag2}<div
      {...restOther}
      ref={setRoot}
      className={"ts-field ts-date-field" + (className ? " " + className : "")}
      style={style}
      data-size={size}
      data-month={short ? "short" : "numeric"}
      data-disabled={flag(inert)}
      data-readonly={flag(readOnly)}
      data-invalid={flag(marked)}
      data-error={flag(!!shownError)}
      data-open={flag(isOpen)}
      data-empty={flag(empty)}
      onFocus={restFocus}
      onBlur={onRootBlur}
    >
      {hasLabel && <FieldLabel as="span" id={labelId} required={required}>{label}</FieldLabel>}
      <div
        ref={boxRef}
        className={"ts-box ts-date-field__box" + (marked ? " is-error" : "") + (inert ? " is-disabled" : "")}
        role="group"
        aria-labelledby={hasLabel ? labelId : undefined}
        aria-label={hasLabel ? undefined : ariaLabel || say("name")}
        aria-describedby={msgId}
        data-force={forceState === "focus" ? "focus" : undefined}
        onMouseDown={(e) => {
          // a press on the box's own padding puts focus in the first empty part (or the first part)
          if (e.target !== e.currentTarget || inert) return;
          e.preventDefault();
          const p = live.current.parts;
          const j = segKinds.findIndex((k) => valueOf(k, p) == null);
          focusSeg(j < 0 ? 0 : j);
        }}
      >
        <div className="ts-date-field__segs" onCopy={onCopy} onPaste={onPaste}>
          {L.items.map((it, idx) => {
            if (!it.kind) return <span key={"lit" + idx} className="ts-date-field__sep" aria-hidden="true">{it.lit}</span>;
            const i = segKinds.indexOf(it.kind);
            const kind = it.kind;
            const v = valueOf(kind, scene);
            const [lo, hi] = rangeOf(kind, scene);
            const text = textOf(kind, scene);
            const numeric = !(kind === "month" && short && v >= 1);
            const ph = kind === "day" ? say("dayPlaceholder") : kind === "month" ? say("monthPlaceholder") : say("yearPlaceholder");
            const isEmpty = v == null;
            return (
              <span
                key={"seg-" + kind}
                ref={(el) => { segRefs.current[i] = el; }}
                className={"ts-date-field__seg" + (isEmpty ? " is-empty" : "") + (forceState === "focus" && i === 0 ? " is-forced" : "")}
                data-segment={kind}
                role="spinbutton"
                tabIndex={inert ? -1 : 0}
                contentEditable={editable ? true : undefined}
                suppressContentEditableWarning
                inputMode="numeric"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                aria-label={say(kind)}
                aria-valuemin={lo}
                aria-valuemax={hi}
                aria-valuenow={v == null || v === 0 ? undefined : v}
                aria-valuetext={ariaVal(kind, scene)}
                aria-describedby={msgId}
                aria-invalid={marked || undefined}
                aria-required={required || undefined}
                aria-disabled={inert || undefined}
                aria-readonly={readOnly || undefined}
                onKeyDown={(e) => onKey(e, i)}
                onFocus={() => { if (buf.current.i !== i) buf.current = { i, t: "", letters: "" }; }}
              >
                <span className="ts-date-field__in" contentEditable={false} aria-hidden="true">
                  {short && kind === "month"
                    ? [ph, ...L.names].map((s, k) => <span key={"z" + k} className="ts-date-field__sizer">{s}</span>)
                    : null}
                  <Reel text={text} numeric={numeric} dir={dirs[kind]} spring={spring} sizers={numeric ? [L.digits, Array.from(String(ph))] : null} />
                </span>
              </span>
            );
          })}
        </div>
        {(clearable || (calendar && !readOnly)) && (
          <div className="ts-date-field__end">
            {clearable && !empty && editable && (
              <button type="button" className="ts-date-field__btn" aria-label={say("clear")} onClick={onClear}>
                <Icon name="x" size={16} stroke={2} />
              </button>
            )}
            {calendar && !readOnly && (
              <Popover
                ref={panelRef}
                open={isOpen}
                onOpenChange={onOpenChange}
                anchorRef={boxRef}
                placement="bottom-end"
                offset={10}
                width={touch ? 344 : 312}
                showArrow={false}
                disabled={inert}
                aria-labelledby={hasLabel ? labelId : undefined}
                aria-label={hasLabel ? undefined : say("calendar")}
                trigger={({ open: _o, ref: tref, ...tp }) => (
                  <button
                    {...tp}
                    ref={(el) => { btnRef.current = el; if (tref) tref.current = el; }}
                    type="button"
                    className="ts-date-field__btn"
                    aria-label={say("openCalendar")}
                    disabled={inert}
                  >
                    <Icon name="calendar" size={17} stroke={1.9} />
                  </button>
                )}
              >
                <DatePicker
                  className="ts-date-field__cal"
                  data-autofocus=""
                  mode="single"
                  months={1}
                  weekStartsOn={weekStartsOn}
                  disablePast={false}
                  min={minIso ?? undefined}
                  max={maxIso ?? undefined}
                  isDateDisabled={isDateDisabled}
                  locale={loc}
                  today={today ?? undefined}
                  value={iso}
                  onChange={onPick}
                  month={view ?? undefined}
                  onMonthChange={(m) => setView(m)}
                  aria-labelledby={hasLabel ? labelId : undefined}
                  aria-label={hasLabel ? undefined : say("calendar")}
                />
              </Popover>
            )}
          </div>
        )}
      </div>
      <FieldMessage id={msgId} hint={noteText || hint} error={shownError} />
      {name && <input type="hidden" name={name} value={formIso ?? ""} disabled={inert} />}
      <input ref={proxyRef} className="ts-date-field__proxy" tabIndex={-1} aria-hidden="true" required={required} disabled={inert}
        value={iso ? "1" : ""} onChange={() => {}}
        onInvalid={(e) => {
          e.preventDefault();
          setMissing(true);
          const p = live.current.parts;
          const j = segKinds.findIndex((k) => valueOf(k, p) == null);
          focusSeg(j < 0 ? 0 : j);
        }} />
    </div></>
  );
});

/** The digits of one part. Each character is a column; a column whose character changes rolls the new one in from
 *  the side the step came from (dir 1: up, as a value counts up; -1: down) and the old one out the other side, on
 *  the named spring; dir 0 lands at once. A month name rolls as one column. */
function Reel({ text, numeric, dir, spring, sizers }) {
  const cols = numeric ? Array.from(String(text)) : [String(text)];
  return (
    <span className={"ts-date-field__face" + (numeric ? " is-numeric" : "")}>
      {cols.map((c, i) => <Col key={(numeric ? "n" : "w") + cols.length + "-" + i} ch={c} dir={dir} spring={spring} sizers={sizers ? [...sizers[0], sizers[1][i] ?? ""] : null} />)}
    </span>
  );
}

function Col({ ch, dir, spring, sizers }) {
  const reduce = useReducedMotion();
  const g = [useRef(null), useRef(null)];
  const st = useRef({ pos: [0, 100], anim: [null, null] });
  const [slots, setSlots] = useState({ t: [ch, ""], on: 0, seen: ch, dir: 0, n: 0 });
  if (slots.seen !== ch) {
    const d = reduce ? 0 : dir;
    const on = slots.on, other = 1 - on;
    if (d) { const t = [...slots.t]; t[other] = ch; setSlots({ t, on: other, seen: ch, dir: d, n: slots.n + 1 }); }
    else { const t = ["", ""]; t[on] = ch; setSlots({ t, on, seen: ch, dir: 0, n: slots.n + 1 }); }
  }
  const write = (k) => {
    const el = g[k].current;
    if (!el) return;
    const p = st.current.pos[k];
    const hidden = Math.abs(p) >= 100;
    el.style.transform = p === 0 || hidden ? "" : `translateY(${p.toFixed(3)}%)`;
    el.style.visibility = hidden ? "hidden" : "";
  };
  useIsoLayoutEffect(() => {
    const S = st.current, on = slots.on, other = 1 - on;
    S.cur = slots.n;
    S.anim.forEach((a) => a?.stop());
    S.anim = [null, null];
    if (!slots.dir) {
      S.pos[on] = 0; S.pos[other] = 100;
      write(on); write(other);
      for (const k of [0, 1]) if (g[k].current) g[k].current.style.willChange = "";
      return;
    }
    const d = slots.dir, n = slots.n;
    const from = S.pos[other];   // where the old character stands now: at rest, or partway out of an earlier roll
    S.pos[on] = d * 100; write(on);
    const sp = springOf(spring);
    // started inside the frame loop, so the first painted frame of the travel is where things stood
    frame.update(() => {
      if (S.cur !== n) return;
      for (const k of [0, 1]) if (g[k].current) g[k].current.style.willChange = "transform";
      S.pos[other] = Math.abs(from) >= 100 ? 0 : from;
      write(other);
      S.anim[on] = animate(d * 100, 0, { ...sp, onUpdate: (v) => { S.pos[on] = v; write(on); } });
      S.anim[other] = animate(S.pos[other], -d * 100, { ...sp, onUpdate: (v) => { S.pos[other] = v; write(other); } });
      Promise.all(S.anim.map((a) => a.finished ?? a)).then(() => {
        if (S.cur !== n) return;   // a newer change took this column over
        S.pos[on] = 0; S.pos[other] = 100; write(on); write(other);
        for (const k of [0, 1]) if (g[k].current) g[k].current.style.willChange = "";
        setSlots((s) => (s.n === n ? { ...s, t: s.t.map((x, k) => (k === on ? x : "")) } : s));
      }, () => {});
    });
  }, [slots.n]);
  useEffect(() => () => st.current.anim.forEach((a) => a?.stop()), []);
  return (
    <span className="ts-date-field__col">
      {sizers && sizers.map((s, k) => <span key={"s" + k} className="ts-date-field__sizer">{s}</span>)}
      <span ref={g[0]} className="ts-date-field__glyph">{slots.t[0]}</span>
      <span ref={g[1]} className="ts-date-field__glyph" style={{ visibility: "hidden" }}>{slots.t[1]}</span>
    </span>
  );
}

// ── the gallery sample (`demo`): a delivery booking, not a bare box ───────────────────────────────────────────────
const weekend = (d) => d.getDay() === 0 || d.getDay() === 6;
const DateFieldDemo = forwardRef(function DateFieldDemo({ size, month, spring, labels, weekStartsOn, locale, forceState, className, style, rest }, ref) {
  const sheetTag = useStyles("ts-date-field", CSS);
  const loc = useLocale(locale);
  const titleId = useId();
  const [today, setToday] = useState(null);
  useEffect(() => { const n = new Date(); setToday(`${pad(n.getFullYear(), 4)}-${pad(n.getMonth() + 1, 2)}-${pad(n.getDate(), 2)}`); }, []);
  const [born, setBorn] = useState(null);
  const [delivery, setDelivery] = useState(null);
  // the sample hint writes an example in the reader's own order, through Intl
  const example = useMemo(() => { try { return new Intl.DateTimeFormat(loc, { day: "2-digit", month: "2-digit", year: "numeric", calendar: "gregory", timeZone: "UTC" }).format(utc(1990, 7, 14)); } catch { return "1990-07-14"; } }, [loc]);
  const arriving = useMemo(() => {
    const r = readDate(delivery);
    if (!r) return null;
    try { return new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", calendar: "gregory", timeZone: "UTC" }).format(utc(r.y, r.m, r.d)); } catch { return delivery; }
  }, [delivery, loc]);
  const shared = { size, month, spring, labels, weekStartsOn, locale };
  return (
    <>{sheetTag}<section ref={ref} className={"ts-date-field-demo" + (className ? " " + className : "")} style={style} aria-labelledby={titleId} {...rest}>
      <div>
        <h3 id={titleId} className="ts-date-field-demo__title">Delivery details</h3>
        <p className="ts-date-field-demo__sub">Northwind checks the age on some orders, and delivers on weekdays.</p>
      </div>
      <DateField {...shared} label="Date of birth" name="birth" calendar={false} max={today ?? undefined} hint={`For example, ${example}`}
        value={born} onChange={setBorn} forceState={forceState === "disabled" ? "disabled" : undefined} />
      <DateField {...shared} label="Delivery date" name="delivery" clearable min={today ?? undefined} isDateDisabled={weekend} hint="Weekdays from today."
        value={delivery} onChange={setDelivery} forceState={forceState} />
      <p className="ts-date-field-demo__sum" aria-live="polite">{arriving ? <>Arriving <b>{arriving}</b>, between 9 and 5.</> : "No delivery date chosen yet."}</p>
    </section></>
  );
});
