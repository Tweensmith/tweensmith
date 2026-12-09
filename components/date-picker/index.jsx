"use client";
import { forwardRef, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "motion/react";
import { registerStyles, useStyles, useLocale, useReducedMotion, useDir, usePhrases, flag, typeVar } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";

// Promised variables (meta.json "styling") are read here with their default, never declared: --ts-date-picker-fill,
// -radius, -line and -range-fill. Sizes are on the type scale where today's size is on it; the rest keep their number.
const CSS = `
.ts-dp{position:relative;box-sizing:border-box;display:inline-flex;flex-direction:column;gap:14px;padding:16px;font-family:var(--ts-font);color:var(--ts-ink);max-width:100%;
  background:var(--ts-date-picker-fill,var(--ts-surface));border-radius:var(--ts-date-picker-radius,calc(var(--ts-radius-lg) + 2px));box-shadow:0 0 0 1px var(--ts-date-picker-line,var(--ts-line)),0 24px 60px -30px color-mix(in srgb,var(--ts-bg) 80%,transparent)}
.ts-dp.is-invalid{box-shadow:0 0 0 1px color-mix(in srgb,var(--ts-danger) 70%,transparent),0 24px 60px -30px color-mix(in srgb,var(--ts-bg) 80%,transparent)}
.ts-dp.is-disabled .ts-dp__top,.ts-dp.is-disabled .ts-dp__clip{opacity:.55}
/* the header never sets the card's width: the months do, and a date too long for that width wraps */
.ts-dp__top{display:flex;align-items:center;gap:8px;width:0;min-width:100%}
.ts-dp__sum{display:flex;flex-direction:column;gap:2px;min-width:0}
.ts-dp__sum b{font-size:${typeVar("h5", "size")};font-weight:${typeVar("h5", "weight")};letter-spacing:-0.01em;white-space:normal;text-wrap:balance}
.ts-dp__sum > span{font-size:${typeVar("small", "size")};color:var(--ts-ink2)}
.ts-dp__nav{margin-inline-start:auto;display:flex;gap:4px}
.ts-dp__navbtn,.ts-dp__clear{all:unset;box-sizing:border-box;display:grid;place-items:center;width:34px;height:34px;border-radius:var(--ts-radius-sm);cursor:pointer;color:var(--ts-ink);background:var(--ts-surface2)}
/* the header's date in words a screen reader is given in full, while the eye gets the short form */
.ts-dp__sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ts-dp__clear{width:auto;padding:0 6px;font-size:${typeVar("small", "size")};color:var(--ts-ink2);background:none}
/* right to left: the earlier month is on the right, so each month arrow points the way it turns */
.ts-dp__navbtn:dir(rtl) svg{scale:-1 1}
.ts-dp__navbtn:hover:not(:disabled),.ts-dp__clear:hover{background:color-mix(in srgb,var(--ts-surface2) 80%,var(--ts-ink))}
.ts-dp__navbtn:disabled{opacity:.35;cursor:not-allowed}
.ts-dp__navbtn:focus-visible,.ts-dp__clear:focus-visible{outline:2px solid var(--ts-focus);outline-offset:2px}
.ts-dp__clip{position:relative;overflow:hidden}
.ts-dp__months{display:flex;flex-wrap:wrap;gap:18px 28px}
.ts-dp__month{display:flex;flex-direction:column;gap:6px;width:calc(var(--dp-cell) * 7)}
.ts-dp__title{text-align:center;font-size:${typeVar("h6", "size")};font-weight:${typeVar("h6", "weight")};height:22px}
.ts-dp__row{display:grid;grid-template-columns:repeat(7,var(--dp-cell))}
.ts-dp__dow{display:grid;place-items:center;height:26px;font-family:var(--ts-font-mono);font-size:${typeVar("eyebrow", "size")};letter-spacing:.06em;text-transform:uppercase;color:var(--ts-ink2)}
.ts-dp__cell{position:relative;height:var(--dp-cell);display:grid;place-items:center}
/* the band runs from the start day to the end day in reading order: its caps and its row-end rounding are logical sides */
.ts-dp__band{position:absolute;top:3px;bottom:3px;inset-inline:0;background:var(--ts-date-picker-range-fill,color-mix(in srgb,var(--ts-accent) 16%,transparent))}
.ts-dp__band.is-start{inset-inline-start:50%}
.ts-dp__band.is-end{inset-inline-end:50%}
.ts-dp__band.is-preview{background:color-mix(in srgb,var(--ts-accent) 9%,transparent)}
.ts-dp__cell:nth-child(7n+1) .ts-dp__band:not(.is-start){border-start-start-radius:99px;border-end-start-radius:99px}
.ts-dp__cell:nth-child(7n) .ts-dp__band:not(.is-end){border-start-end-radius:99px;border-end-end-radius:99px}
.ts-dp__day{all:unset;box-sizing:border-box;position:relative;display:grid;place-items:center;width:calc(var(--dp-cell) - 4px);height:calc(var(--dp-cell) - 4px);border-radius:99px;
  font-size:${typeVar("body", "size")};font-variant-numeric:tabular-nums;cursor:pointer;color:var(--ts-ink);transition:background-color .12s}
.ts-dp__day:hover{background:var(--ts-surface2)}
.ts-dp[data-readonly] .ts-dp__day{cursor:default}
.ts-dp__day:focus-visible,.ts-dp__day[data-force=focus]{outline:2px solid var(--ts-focus);outline-offset:1px}
.ts-dp__day.is-today::after{content:"";position:absolute;bottom:5px;width:4px;height:4px;border-radius:99px;background:var(--ts-accent)}
.ts-dp__day.is-edge{color:var(--ts-accent-ink);font-weight:650}
.ts-dp__day.is-edge.is-today::after{background:var(--ts-accent-ink)}
.ts-dp__day.is-off{color:color-mix(in srgb,var(--ts-ink2) 55%,transparent);cursor:not-allowed;text-decoration:line-through;text-decoration-thickness:1px}
.ts-dp__day.is-off:hover,.ts-dp__day:disabled:hover{background:none}
.ts-dp__day:disabled{cursor:not-allowed}
.ts-dp__dot{position:absolute;inset:0;border-radius:99px;background:var(--ts-accent)}
.ts-dp__day > span:not(.ts-dp__dot){position:relative}
.ts-dp__navbtn,.ts-dp__clear{position:relative}
.ts-dp__clip{touch-action:pan-y}
.ts-dp__err{margin:-4px 0 0;font-size:${typeVar("small", "size")};line-height:1.4;color:color-mix(in srgb,var(--ts-danger) 70%,var(--ts-ink))}
.ts-dp__proxy{position:absolute;left:50%;bottom:0;width:1px;height:1px;padding:0;margin:0;border:0;opacity:0;pointer-events:none}
@media (max-width:640px),(pointer:coarse){
  .ts-dp{display:flex;width:100%;max-width:420px;padding:16px 14px}
  .ts-dp__nav{gap:6px}
  .ts-dp__navbtn{width:44px;height:44px}
  .ts-dp__clear{height:44px;font-size:${typeVar("body", "size")}}
  .ts-dp__months{flex-direction:column;flex-wrap:nowrap;gap:22px}
  .ts-dp__month{width:100%}
  .ts-dp__row{grid-template-columns:repeat(7,minmax(0,1fr))}
  .ts-dp__dow{font-size:${typeVar("eyebrow", "size")}}
  .ts-dp__cell{height:46px}
  .ts-dp__day{width:min(44px,100%);height:44px;font-size:15px}
  .ts-dp__title{font-size:15px}
  .ts-dp__err{font-size:${typeVar("body", "size")}}
}
`;
registerStyles("ts-date-picker", CSS);

const MS_DAY = 864e5;
const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const same = (a, b) => !!a && !!b && a.getTime() === b.getTime();
const diffDays = (a, b) => Math.round((startOf(b) - startOf(a)) / MS_DAY);
const pad = (n) => String(n).padStart(2, "0");
/** "YYYY-MM-DD" in local time (what a form field and a server date column expect), or "" */
const isoOf = (d) => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : "");
/** a Date, a "YYYY-MM-DD" string (read as a local day) or a timestamp → a local midnight Date, else null */
function toDate(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v) ? null : startOf(v);
  if (typeof v === "string") {
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  const d = new Date(v);
  return isNaN(d) ? null : startOf(d);
}
/** value in any accepted shape → { start, end } of Dates (end is always null in single mode) */
function norm(v, single) {
  if (v == null) return { start: null, end: null };
  if (v instanceof Date || typeof v === "string" || typeof v === "number") return { start: toDate(v), end: null };
  const start = toDate(v.start);
  return { start, end: single || !start ? null : toDate(v.end) };
}

function monthGrid(first, weekStartsOn) {
  const lead = (first.getDay() - weekStartsOn + 7) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: lead }, () => null);
  for (let i = 1; i <= days; i++) cells.push(new Date(first.getFullYear(), first.getMonth(), i));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/* Every word the component writes or announces, read through usePhrases("date-picker", LABELS, labels): the `labels`
   prop wins, then a Phrasebook given to <Theme> (its "date-picker" section, then "common"), then this table. Dates,
   month and weekday names come from Intl, and {number} is the count written in the locale's digits. The gallery
   sample's booking words (DEMO_LABELS) are sample content, not part of the table. */
const LABELS = {
  emptyRange: "Add dates",                 // the heading of a range picker with no day picked
  emptySingle: "Pick a date",              // the heading of a single picker with no day picked
  pickStart: "Pick a start date",          // the line under the heading while no day is picked
  pickEnd: "Pick an end date",             // the line under it once the start is picked
  chooseOne: "Choose one day",             // single mode: the line under an empty heading
  range: "{start} – {end}",                // the heading of a range; {start} and {end} are short dates
  rangeOpen: "{start} – ?",                // the heading while the end is still to pick
  dayCount: { one: "{number} day", other: "{number} days" },       // the length of a range when `unit` is "day"
  nightCount: { one: "{number} night", other: "{number} nights" }, // the same when `unit` is "night"
  unitCount: { one: "{number} {unit}", other: "{number} {unit}s" }, // the same for any other `unit`
  preview: "{length} · {confirm}",         // the line while the band follows the pointer; {length} is the count above
  confirm: "pick to confirm",               // the band also follows the arrow keys, so the word fits a key as well as a pointer
  today: "Today",                          // single mode: the line under a picked day that is today
  daysAgo: { one: "{number} day ago", other: "{number} days ago" },    // single mode: a picked day before today
  daysAway: { one: "{number} day away", other: "{number} days away" }, // single mode: a picked day after today
  clear: "Clear",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  withMark: "{label}, {mark}",             // a day's name for screen readers with one mark added (the marks below)
  startMark: "start",
  endMark: "end",
  selectedMark: "selected",
  todayMark: "today",
  requiredRange: "Choose a start and an end date",
  requiredSingle: "Choose a date",
};
const DEMO_LABELS = { pickStart: "Pick your check-in date", pickEnd: "Pick your check-out date", startMark: "check-in", endMark: "check-out" };
const FMT = {
  short: { month: "short", day: "numeric" },
  medium: { weekday: "short", month: "short", day: "numeric", year: "numeric" },   // the header's date: one line beside Clear and the month buttons
  long: { weekday: "long", month: "long", day: "numeric", year: "numeric" },
  month: { month: "long", year: "numeric" },
  weekday: { weekday: "short" },
  weekdayLong: { weekday: "long" },
};

/**
 * DatePicker — single date or a start / end range, one or two months side by side.
 * Signature: months slide in the direction you travel, and while picking a range the band
 * follows the pointer so you see the span before you commit; the header counts the days (or `unit`).
 * ARIA grid with roving focus: arrows move by day / week, PageUp/PageDown by month, Home/End by week, Enter picks.
 * Right to left the grid, the band and the month arrows mirror, and the left and right arrow keys and a sideways
 * swipe follow what is on screen (the arrow key pointing at the next day moves to it).
 *
 * `mode` picks "range" or "single"; `months` shows one or two; `weekStartsOn` is 0 (Sunday) or 1 (Monday); `cell`
 * sets the day size in px on wide screens.
 * Value: `value` / `defaultValue` / `onChange`. Range mode takes { start, end }; single mode takes a date (or { start }).
 * Dates may be Date objects or "YYYY-MM-DD" strings. onChange(next, iso) gets { start, end } as Dates plus the same
 * pair as "YYYY-MM-DD" strings. With no value it shows no selection; `startOffset` / `length` are the older way to
 * start with a range (days from today, then its length; -1 for none); `demo` turns on the gallery's booking sample.
 * The month in view: `month` / `defaultMonth` / `onMonthChange`. Bounds: `disablePast`, `min`, `max`, `isDateDisabled`;
 * `today` sets the day treated as today.
 * In a <form>, `name` puts the date in FormData ("YYYY-MM-DD"); range mode posts `startName` / `endName`
 * (default `${name}Start` / `${name}End`). `required` blocks submit until a date (both ends in range mode) is chosen;
 * `error` shows your own message; `disabled` makes it inert, `readOnly` lets it be browsed but not changed.
 * Formatting goes through Intl with `locale` (default: the Theme's locale), or your own `formatDate(date, kind)`; the
 * count under a range is `unit` ("day", "night") or your `formatCount(n)`.
 * `labels` replaces any word in LABELS (a Phrasebook on <Theme> does the same for a whole app; an older `relative`
 * function still writes the line under a single day). `id` and the aria-label / -labelledby / -describedby props name
 * the root group. The ref is the root; its .focus() moves focus to the day a keyboard user would land on;
 * `className`, `style` and other props go to the root.
 */
export const DatePicker = forwardRef(function DatePicker({
  mode = "range",
  months = 2,
  weekStartsOn = 1,
  disablePast = true,
  startOffset = -1,
  length = 5,
  unit = "day",
  cell = 40,
  value: valueProp,
  defaultValue,
  onChange,
  month: monthProp,
  defaultMonth,
  onMonthChange,
  min,
  max,
  isDateDisabled,
  today: todayProp,
  locale,
  formatDate,
  formatCount,
  labels,
  name,
  startName,
  endName,
  id,
  required = false,
  disabled = false,
  readOnly = false,
  error,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  demo = false,
  className,
  style,
  forceState,
  ...rest
}, ref) {
  // The day treated as today is the `today` prop, else the browser's clock. A server cannot know the reader's day, and
  // Next.js stops a build that reads the clock while it prerenders. So on a server, and in the first drawing over its
  // HTML, the day is not known yet: the picker keeps its place with a hidden stand-in of the same make, and the real
  // calendar follows at once. A page drawn in the browser alone reads the clock on its first drawing.
  const clock = useSyncExternalStore(noClockEvents, clockDay, noDay);
  const given = toDate(todayProp) ? todayProp : null;
  const all = { mode, months, weekStartsOn, disablePast, startOffset, length, unit, cell, valueProp, defaultValue, onChange, monthProp, defaultMonth, onMonthChange, min, max, isDateDisabled,
    locale, formatDate, formatCount, labels, name, startName, endName, id, required, disabled, readOnly, error, ariaLabel, ariaLabelledBy, ariaDescribedBy, demo, className, style, forceState, rest };
  if (!given && !clock) {
    // the stand-in holds no field of a form, calls nobody and is hidden from everyone: it is there for its size
    return <Calendar key="stand-in" {...all} todayProp={STAND_IN_DAY} onChange={undefined} onMonthChange={undefined} name={undefined} startName={undefined} endName={undefined} id={undefined}
      style={{ ...style, visibility: "hidden" }} rest={{ ...rest, "aria-hidden": true }} />;
  }
  return <Calendar key="real" ref={ref} {...all} todayProp={given ?? clock} />;
});

// Today, when the app does not say: the browser's clock as a local day. Nothing tells the picker that the day has
// turned, so there is nothing to listen to; a server answers "not known". The stand-in's day only has to be a day:
// this one opens on months of five weeks, the commoner height, so the real calendar is most often the same size.
const STAND_IN_DAY = "2000-02-01";
const noClockEvents = () => () => {};
const clockDay = () => isoOf(new Date());
const noDay = () => null;

const Calendar = forwardRef(function Calendar({ mode, months, weekStartsOn, disablePast, startOffset, length, unit, cell, valueProp, defaultValue, onChange, monthProp, defaultMonth, onMonthChange, min, max, isDateDisabled,
  todayProp, locale, formatDate, formatCount, labels, name, startName, endName, id, required, disabled, readOnly, error, ariaLabel, ariaLabelledBy, ariaDescribedBy, demo, className, style, forceState, rest }, ref) {
  const sheetTag = useStyles("ts-date-picker", CSS);
  const reduce = useReducedMotion();
  const uid = useId();
  const errId = uid + "err";
  const rootRef = useRef(null);
  const gridRef = useRef(null);
  const proxyRef = useRef(null);
  const swipe = useRef(null); // touch start point: a sideways swipe on the grid turns the month
  const single = mode === "single";
  const todayKey = isoOf(toDate(todayProp));
  const today = useMemo(() => toDate(todayProp), [todayKey]);
  const say = usePhrases("date-picker", LABELS, demo ? { ...DEMO_LABELS, ...labels } : labels);
  // the direction a Theme set, else the page's own once mounted (read only when it is right to left)
  const themeDir = useDir();
  const [cssDir, setCssDir] = useState(null);
  useEffect(() => {
    if (themeDir || !rootRef.current) return;
    setCssDir(getComputedStyle(rootRef.current).direction === "rtl" ? "rtl" : null);
  }, [themeDir]);
  const rtl = (themeDir ?? cssDir) === "rtl";

  // ---- value: controlled (value + onChange) or uncontrolled (defaultValue, or the legacy startOffset / length)
  const initial = useMemo(() => {
    if (defaultValue !== undefined) return norm(defaultValue, single);
    const s = startOffset >= 0 ? addDays(today, startOffset) : null;
    return { start: s, end: !single && s && length > 0 ? addDays(s, length) : null };
  }, []);
  const [inner, setInner] = useState(initial);
  const controlled = valueProp !== undefined;
  const cur = controlled ? norm(valueProp, single) : inner;
  const start = cur.start;
  const end = single ? null : cur.end;
  const setValue = (next) => {
    if (!controlled) setInner(next);
    onChange?.(next, { start: isoOf(next.start) || null, end: isoOf(next.end) || null });
  };

  // ---- the month in view: controlled (month + onMonthChange) or its own
  const [viewInner, setViewInner] = useState(() => addMonths(toDate(defaultMonth) ?? start ?? today, 0));
  const view = monthProp !== undefined && toDate(monthProp) ? addMonths(toDate(monthProp), 0) : viewInner;
  const setView = (d) => {
    const m = addMonths(d, 0);
    if (same(m, view)) return;
    if (monthProp === undefined) setViewInner(m);
    onMonthChange?.(isoOf(m), { date: m });
  };

  const [hover, setHover] = useState(null);
  const [dir, setDir] = useState(1);
  const [focus, setFocus] = useState(start ?? today);
  const [missing, setMissing] = useState(false);   // a submit found it empty while required
  const kbd = useRef(false);
  const spent = useRef(null);   // the month button whose press took the calendar as far as it goes
  const count = Math.max(1, Math.min(2, months));
  const inert = disabled || forceState === "disabled";
  const locked = inert || readOnly;

  // ---- formatting: Intl in the caller's locale, else the Theme's ("en-US" by default)
  const loc = useLocale(locale);
  const fmt = useMemo(() => {
    const cache = {};
    const lang = (() => { try { return new Intl.DateTimeFormat(loc).resolvedOptions().locale; } catch { return "en"; } })();
    return (d, kind) => {
      if (formatDate) { const s = formatDate(d, kind); if (s != null) return s; }
      cache[kind] ??= new Intl.DateTimeFormat(loc, FMT[kind]);
      const s = cache[kind].format(d);
      return kind === "weekday" && /^en\b/i.test(lang) ? s.slice(0, 2) : s;
    };
  }, [loc, formatDate]);
  // counts and day numbers in the same locale's digits, ungrouped (so an English or German page reads as it always did)
  const nf = useMemo(() => { try { return new Intl.NumberFormat(loc, { useGrouping: false }); } catch { return new Intl.NumberFormat("en", { useGrouping: false }); } }, [loc]);
  const dows = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + ((i + weekStartsOn) % 7)));
    let short = days.map((d) => fmt(d, "weekday"));
    // where the short weekday names are whole words (Arabic, Hebrew, Persian), seven of them do not fit seven
    // columns: those languages get their one-letter names. A caller's own formatDate is left as it wrote it.
    if (!formatDate && short.some((s) => s.length > 4)) {
      try {
        const narrow = new Intl.DateTimeFormat(loc, { weekday: "narrow" });
        const letters = days.map((d) => narrow.format(d));
        // a language the browser has no one-letter names for answers in Latin letters: its own words are better
        if (!(letters.every((s) => /^[\x00-\x7f]+$/.test(s)) && short.some((s) => /[^\x00-\x7f]/.test(s)))) short = letters;
      } catch { /* keep the short names */ }
    }
    return days.map((d, i) => ({ short: short[i], long: fmt(d, "weekdayLong") }));
  }, [weekStartsOn, fmt, formatDate, loc]);

  // ---- which days can be picked
  const lo = useMemo(() => {
    const m = toDate(min);
    return disablePast ? (m && m > today ? m : today) : m;
  }, [disablePast, today, isoOf(toDate(min))]);
  const hi = toDate(max);
  const isOff = (d) => (lo && d < lo) || (hi && d > hi) || (!!isDateDisabled && !!isDateDisabled(d, isoOf(d)));
  const canPrev = !inert && (!lo || addMonths(view, -1) >= addMonths(lo, 0));
  const canNext = !inert && (!hi || addMonths(view, count) <= hi);
  const go = (n, e) => {
    if (n < 0 ? !canPrev : !canNext) return;
    const v = addMonths(view, n);
    // a month button that cannot go further after this press turns disabled: remember it, so focus can be handed on
    if (e && (n < 0 ? !!lo && addMonths(v, -1) < addMonths(lo, 0) : !!hi && addMonths(v, count) > hi)) spent.current = e.currentTarget;
    setDir(n);
    setView(v);
  };

  // keep the focused date on screen
  const ensureVisible = (d) => {
    const first = addMonths(view, 0), lastEnd = addMonths(view, count);
    if (d < first) { setDir(-1); setView(addMonths(d, 0)); }
    else if (d >= lastEnd) { setDir(1); setView(addMonths(d, -(count - 1))); }
  };
  useEffect(() => {
    if (!kbd.current) return;
    gridRef.current?.querySelector(`[data-view="${view.getTime()}"] [data-date="${focus.getTime()}"]`)?.focus();
  }, [focus, view]);
  // a month button that turned disabled while it had focus hands focus to the other month button, where one more
  // press only turns the month back; with neither left, to the day that takes Tab. Focus is never dropped on the page
  useEffect(() => {
    const from = spent.current;
    spent.current = null;
    if (!from || !from.disabled) return;
    const at = from.ownerDocument.activeElement;
    if (at !== from && at !== from.ownerDocument.body) return;
    const other = [...(rootRef.current?.querySelectorAll(".ts-dp__navbtn") ?? [])].find((b) => b !== from && !b.disabled);
    (other ?? gridRef.current?.querySelector(`[data-view="${view.getTime()}"] .ts-dp__day[tabindex="0"]:not(:disabled)`))?.focus();
  }, [view]);

  const complete = single ? !!start : !!(start && end);
  useEffect(() => { if (complete) setMissing(false); }, [complete]);

  const pick = (d) => {
    if (locked || isOff(d)) return;
    setFocus(d);
    if (single) { setValue({ start: d, end: null }); return; }
    if (!start || end || d <= start) setValue({ start: d, end: null });
    else { setHover(null); setValue({ start, end: d }); }
  };
  const clear = (e) => {
    if (locked) return;
    // Clear goes away as it is pressed: if it has focus, focus goes on to the day that takes Tab instead of being
    // dropped on the page (a press with a pointer does not scroll to that day)
    const pressed = e?.currentTarget;
    if (pressed && pressed === pressed.ownerDocument.activeElement) {
      gridRef.current?.querySelector(`[data-view="${view.getTime()}"] .ts-dp__day[tabindex="0"]:not(:disabled)`)?.focus({ preventScroll: e.detail !== 0 });
    }
    setHover(null);
    setValue({ start: null, end: null });
  };

  // A day that cannot be picked cannot take focus, so a move that would land on one carries on to the next day that
  // can. Arrows keep their stride (a day, or a week on the same weekday). Home, End and a move stopped at the first
  // or last day come back toward the day they left. PageUp and PageDown take the nearest usable day of the month
  // they land in. With no such day the move does nothing.
  const landing = (to, key, held) => {
    if (!isOff(to)) return to;
    if (same(to, focus)) return null;
    if (key === "PageUp" || key === "PageDown") {
      for (let n = 1; n < 31; n++) for (const d of [addDays(to, n), addDays(to, -n)]) if (d.getMonth() === to.getMonth() && !isOff(d)) return d;
      return null;
    }
    const back = held || key === "Home" || key === "End";
    const way = (to < focus ? -1 : 1) * (back ? -1 : 1), stride = !back && (key === "ArrowUp" || key === "ArrowDown") ? 7 : 1;
    for (let d = addDays(to, way * stride), n = 0; n < (stride === 7 ? 53 : 366) && (back ? !same(d, focus) : !(lo && d < lo) && !(hi && d > hi)); d = addDays(d, way * stride), n++) if (!isOff(d)) return d;
    return null;
  };

  const onKey = (e) => {
    if (inert) return;
    // right to left the next day is on the left, so the left arrow moves to it
    const map = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7 };
    let next = null;
    if (e.key in map) next = addDays(focus, map[e.key]);
    else if (e.key === "PageUp" || e.key === "PageDown") {
      const m = e.key === "PageUp" ? -1 : 1;
      const t = new Date(focus.getFullYear(), focus.getMonth() + m, 1);
      next = new Date(t.getFullYear(), t.getMonth(), Math.min(focus.getDate(), new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
    } else if (e.key === "Home") next = addDays(focus, -((focus.getDay() - weekStartsOn + 7) % 7));
    else if (e.key === "End") next = addDays(focus, 6 - ((focus.getDay() - weekStartsOn + 7) % 7));
    // a key held down picks nothing: Enter held on Clear lands here once Clear is gone
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) pick(focus); return; }
    if (!next) return;
    e.preventDefault();
    let held = false;
    if (lo && next < lo) { next = lo; held = true; }
    if (hi && next > hi) { next = hi; held = true; }
    next = landing(next, e.key, held);
    if (!next) return;
    kbd.current = true;
    setFocus(next);
    if (!single && start && !end && !readOnly) setHover(next);
    ensureVisible(next);
  };

  // one tabbable day: the focused one if it is on screen, else the first usable day shown
  const visEnd = addMonths(view, count);
  const tabDate = focus >= view && focus < visEnd && !isOff(focus) ? focus
    : (() => { let d = new Date(view); while (isOff(d) && d < visEnd) d = addDays(d, 1); return d; })();

  // the ref is the root; its focus() lands on the tabbable day
  const setRef = useCallback((el) => {
    rootRef.current = el;
    if (el) el.focus = (opts) => {
      const t = el.querySelector('.ts-dp__day[tabindex="0"]:not(:disabled)');
      if (t) t.focus(opts); else HTMLElement.prototype.focus.call(el, opts);
    };
    if (typeof ref === "function") ref(el); else if (ref) ref.current = el;
  }, [ref]);

  // a <form> reset returns to the starting value
  const onResetRef = useRef(null);
  onResetRef.current = () => { setMissing(false); setHover(null); setValue(initial); };
  useEffect(() => {
    const form = proxyRef.current?.form;
    if (!form) return;
    const onReset = () => onResetRef.current();
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);   // once: a listener re-added mid-dispatch (another field's reset re-rendering the page) never runs

  // what the band shows: committed range, or start → hover while picking
  const tail = end ?? (!single && start && hover && hover > start ? hover : null);
  const previewing = !end && !!tail;
  const nights = start && tail ? diffDays(start, tail) : 0;
  const countText = (n) => formatCount ? formatCount(n)
    : say(unit === "day" ? "dayCount" : unit === "night" ? "nightCount" : "unitCount", { count: n, number: nf.format(n), unit });
  // single mode: how far the picked day is from today; a caller's own `relative` function (the older way) still wins
  const relative = (n) => labels?.relative != null ? say("relative", { count: n }, n)
    : say(n < 0 ? "daysAgo" : "daysAway", { count: Math.abs(n), number: nf.format(Math.abs(n)) });
  const summary = single
    ? start ? fmt(start, "long") : say("emptySingle")
    : start && tail ? say("range", { start: fmt(start, "short"), end: fmt(tail, "short") }) : start ? say("rangeOpen", { start: fmt(start, "short") }) : say("emptyRange");
  const sub = single
    ? (start ? (diffDays(today, start) === 0 ? say("today") : relative(diffDays(today, start))) : say("chooseOne"))
    : start && tail ? (previewing ? say("preview", { length: countText(nights), confirm: say("confirm") }) : countText(nights)) : start ? say("pickEnd") : say("pickStart");
  // a day's name for screen readers: the long date, then each mark that applies
  const dayName = (d, isStart, isEnd) => {
    let label = fmt(d, "long");
    if (same(d, today)) label = say("withMark", { label, mark: say("todayMark") });
    if (isStart) label = say("withMark", { label, mark: say(single ? "selectedMark" : "startMark") });
    if (isEnd && end) label = say("withMark", { label, mark: say("endMark") });
    return label;
  };

  const shownError = error || (missing ? say(single ? "requiredSingle" : "requiredRange") : "");
  const describedBy = [ariaDescribedBy, shownError ? errId : null].filter(Boolean).join(" ") || undefined;
  const sName = startName ?? (name ? name + "Start" : undefined);
  const eName = endName ?? (name ? name + "End" : undefined);

  return (
    <>{sheetTag}<div
      ref={setRef}
      id={id}
      role="group"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={describedBy}
      aria-disabled={inert || undefined}
      data-disabled={flag(inert)}
      data-readonly={flag(readOnly)}
      data-invalid={flag(!!shownError)}
      className={"ts-dp" + (inert ? " is-disabled" : "") + (shownError ? " is-invalid" : "") + (className ? " " + className : "")}
      style={{ "--dp-cell": cell + "px", ...style }}
      {...rest}
    >
      <div className="ts-dp__top">
        <div className="ts-dp__sum" aria-live="polite">
          <b>{single && start ? <><span aria-hidden="true">{fmt(start, "medium")}</span><span className="ts-dp__sr">{summary}</span></> : summary}</b>
          <span>{sub}</span>
        </div>
        <div className="ts-dp__nav">
          {(start || end) && !locked && <button type="button" className="ts-dp__clear" onClick={clear}>{say("clear")}</button>}
          <button type="button" className="ts-dp__navbtn" aria-label={say("previousMonth")} disabled={!canPrev} onClick={(e) => go(-1, e)}><Icon name="chevronLeft" size={16} stroke={2.2} /></button>
          <button type="button" className="ts-dp__navbtn" aria-label={say("nextMonth")} disabled={!canNext} onClick={(e) => go(1, e)}><Icon name="chevronRight" size={16} stroke={2.2} /></button>
        </div>
      </div>
      <div className="ts-dp__clip" ref={gridRef} onMouseLeave={() => setHover(null)}
        // the keys carry focus from day to day only while focus is in the calendar: once it leaves (Tab to a month
        // button, a press elsewhere), a change of month no longer pulls it back to a day
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) kbd.current = false; }}
        onPointerDown={(e) => { if (e.pointerType !== "mouse") swipe.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const s0 = swipe.current;
          swipe.current = null;
          if (!s0) return;
          const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
          // the next month lies to the right, or to the left right to left: a swipe pulls it into view
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go((dx < 0) !== rtl ? 1 : -1);
        }}
        onPointerCancel={() => { swipe.current = null; }}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={view.getTime()}
            data-view={view.getTime()}
            className="ts-dp__months"
            custom={dir}
            variants={{
              enter: (d) => (reduce ? { opacity: 0 } : { x: d * (rtl ? -60 : 60), opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d) => (reduce ? { opacity: 0 } : { x: d * (rtl ? 60 : -60), opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: "spring", stiffness: 420, damping: 38, opacity: { duration: 0.16 } }}
          >
            {Array.from({ length: count }, (_, mi) => {
              const first = addMonths(view, mi);
              const cells = monthGrid(first, weekStartsOn);
              return (
                <div key={mi} className="ts-dp__month">
                  <div className="ts-dp__title" id={uid + mi}>{fmt(first, "month")}</div>
                  <div role="grid" aria-labelledby={uid + mi} aria-readonly={readOnly || undefined} aria-disabled={inert || undefined} onKeyDown={onKey}>
                    <div role="row" className="ts-dp__row">
                      {dows.map((d, i) => <div key={i} role="columnheader" className="ts-dp__dow" aria-label={d.long}>{d.short}</div>)}
                    </div>
                    {Array.from({ length: cells.length / 7 }, (_, r) => (
                      <div role="row" key={r} className="ts-dp__row">
                        {cells.slice(r * 7, r * 7 + 7).map((d, c) => {
                          if (!d) return <div key={c} role="gridcell" className="ts-dp__cell" />;
                          const isStart = same(d, start), isEnd = same(d, tail);
                          const inside = start && tail && d > start && d < tail;
                          const edge = isStart || (isEnd && !!end) || (isEnd && previewing);
                          const band = !single && start && tail && (inside || ((isStart || isEnd) && !same(start, tail)));
                          const off = isOff(d);
                          return (
                            <div key={c} role="gridcell" className="ts-dp__cell" aria-selected={isStart || isEnd || !!inside}>
                              {band && <span className={"ts-dp__band" + (isStart ? " is-start" : "") + (isEnd ? " is-end" : "") + (previewing ? " is-preview" : "")} />}
                              <button
                                type="button"
                                className={"ts-dp__day" + (same(d, today) ? " is-today" : "") + (edge ? " is-edge" : "") + (off ? " is-off" : "")}
                                data-date={d.getTime()}
                                data-iso={isoOf(d)}
                                data-force={forceState === "focus" && same(d, focus) ? "focus" : undefined}
                                data-selected={flag(isStart || (!!end && (isEnd || !!inside)))}
                                data-current={flag(same(d, today))}
                                data-disabled={flag(off || inert)}
                                tabIndex={same(d, tabDate) ? 0 : -1}
                                disabled={off || inert}
                                aria-label={dayName(d, isStart, isEnd)}
                                aria-pressed={isStart || (isEnd && !!end)}
                                aria-current={same(d, today) ? "date" : undefined}
                                onClick={() => { kbd.current = false; pick(d); }}
                                onMouseEnter={() => !single && !locked && start && !end && setHover(d)}
                                onFocus={() => setFocus(d)}
                              >
                                {edge && (
                                  <motion.span
                                    className="ts-dp__dot"
                                    initial={reduce ? false : { scale: 0.5 }}
                                    animate={{ scale: 1, opacity: previewing && isEnd ? 0.55 : 1 }}
                                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 700, damping: 30 }}
                                  />
                                )}
                                <span>{nf.format(d.getDate())}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      {shownError && <p className="ts-dp__err" id={errId} role="alert">{shownError}</p>}
      {/* form plumbing: the value as "YYYY-MM-DD", and a stand-in that carries `required` (hidden inputs cannot) */}
      {single
        ? name && <input type="hidden" name={name} value={isoOf(start)} disabled={inert} />
        : <>
            {sName && <input type="hidden" name={sName} value={isoOf(start)} disabled={inert} />}
            {eName && <input type="hidden" name={eName} value={isoOf(end)} disabled={inert} />}
          </>}
      <input ref={proxyRef} className="ts-dp__proxy" tabIndex={-1} aria-hidden="true" required={required} disabled={inert}
        value={complete ? "1" : ""} onChange={() => {}}
        onInvalid={(e) => { e.preventDefault(); setMissing(true); rootRef.current?.focus(); }} />
    </div></>
  );
});
