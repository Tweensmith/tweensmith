"use client";
// RollingNumber: each digit is a reel of its own script's ten digits moved by a spring. Columns are keyed from the
// right, so a new leading digit slides in instead of the whole number re-rendering.
// Every character is a box of its own, and boxes take no part in the page's reading order, so the
// order is worked out here: the boxes are laid out left to right in the order the same text would
// read on the page (digits in order in a right-to-left page; a percent sign, a currency or a word
// where the text itself would put them), from the Theme's direction (useDir), else left to right.
import { motion, AnimatePresence } from "motion/react";
import { useDir, useReducedMotion } from "./theme.jsx";

// the signs that go with a number (degree, cent, pound, currency, yen, Arabic percent, per mille), and
// the separators inside or beside one (no-break spaces, the Arabic comma)
const ET = "#$%" + String.fromCharCode(0xb0, 0xa2, 0xa3, 0xa4, 0xa5, 0x609, 0x60a, 0x66a, 0x2030);
const CS = ",./:" + String.fromCharCode(0xa0, 0x202f, 0x60c);

// A digit is any decimal digit of any script (Latin, Arabic-Indic, Persian, Devanagari, Bengali, Thai, Adlam...).
// Unicode keeps each script's ten digits as ten code points in a row, zero first, so a digit's value is its distance
// from its set's zero, and its reel is drawn from the same ten. Sets that stand next to each other (the five
// mathematical sets) are told apart by counting in tens from the first of the run.
const isDigit = (c) => /\p{Nd}/u.test(c);
const ZEROS = new Map();
function zeroOf(c) {
  const cp = c.codePointAt(0);
  if (cp >= 0x30 && cp <= 0x39) return 0x30;
  let z = ZEROS.get(cp);
  if (z === undefined) {
    let s = cp;
    while (s > 0 && isDigit(String.fromCodePoint(s - 1))) s--;
    z = cp - ((cp - s) % 10);
    ZEROS.set(cp, z);
  }
  return z;
}

// the reading-order class of one character, enough for a figure: letters, digits, the signs around numbers
function kindOf(c) {
  const u = c.codePointAt(0);
  if (c >= "0" && c <= "9") return "EN";
  if (u >= 0x06f0 && u <= 0x06f9) return "EN";
  if ((u >= 0x0660 && u <= 0x0669) || u === 0x066b || u === 0x066c) return "AN";
  // other digits: the full-width and mathematical ones read as European numbers, N'Ko's and Adlam's right to left,
  // and every other script's (Devanagari, Bengali, Thai...) left to right, as their letters do
  if ((u >= 0xff10 && u <= 0xff19) || (u >= 0x1d7ce && u <= 0x1d7ff)) return "EN";
  if ((u >= 0x07c0 && u <= 0x07c9) || (u >= 0x1e950 && u <= 0x1e959)) return "R";
  if (isDigit(c)) return "L";
  // the signs and separators before the letters' ranges: the Arabic percent, per mille and comma sit inside the
  // Arabic block but read as number signs, so a Persian 64% keeps its sign after the digits
  if (c === "+" || c === "-" || u === 0x2212) return "ES";
  if (ET.includes(c) || (u >= 0x20a0 && u <= 0x20cf)) return "ET";
  if (CS.includes(c)) return "CS";
  if (u === 0x200e) return "L";
  if (u === 0x200f || (u >= 0x0590 && u <= 0x05ff) || (u >= 0xfb1d && u <= 0xfb4f)) return "R";
  if (u === 0x061c || (u >= 0x0600 && u <= 0x08ff) || (u >= 0xfb50 && u <= 0xfdff) || (u >= 0xfe70 && u <= 0xfeff)) return "AL";
  if (c === " ") return "WS";
  if (/\p{L}/u.test(c)) return "L";
  return "ON";
}

// the order, left to right, in which the characters of `chars` stand on a page of direction `rtl`
// (the Unicode reading-order rules for one line, with no embeddings)
function visualOrder(chars, rtl) {
  const n = chars.length, e = rtl ? 1 : 0, sos = rtl ? "R" : "L";
  const t = chars.map(kindOf);
  if (!t.some((k) => k === "R" || k === "AL" || k === "AN") && !rtl) return chars.map((_, i) => i);
  let strong = sos;
  for (let i = 0; i < n; i++) { const k = t[i]; if (k === "L" || k === "R" || k === "AL") strong = k; else if (k === "EN" && strong === "AL") t[i] = "AN"; }
  for (let i = 0; i < n; i++) if (t[i] === "AL") t[i] = "R";
  for (let i = 1; i < n - 1; i++) {
    if (t[i] === "ES" && t[i - 1] === "EN" && t[i + 1] === "EN") t[i] = "EN";
    else if (t[i] === "CS" && (t[i - 1] === "EN" || t[i - 1] === "AN") && t[i + 1] === t[i - 1]) t[i] = t[i - 1];
  }
  for (let i = 0; i < n; i++) if (t[i] === "ET") {
    let j = i; while (j < n && t[j] === "ET") j++;
    if ((i > 0 && t[i - 1] === "EN") || (j < n && t[j] === "EN")) for (let k = i; k < j; k++) t[k] = "EN";
    i = j - 1;
  }
  for (let i = 0; i < n; i++) if (t[i] === "ES" || t[i] === "ET" || t[i] === "CS") t[i] = "ON";
  strong = sos;
  for (let i = 0; i < n; i++) { const k = t[i]; if (k === "L" || k === "R") strong = k; else if (k === "EN" && strong === "L") t[i] = "L"; }
  const dirOf = (k) => (k === "L" ? "L" : k === "R" || k === "EN" || k === "AN" ? "R" : null);
  for (let i = 0; i < n; i++) if (!dirOf(t[i])) {
    let j = i; while (j < n && !dirOf(t[j])) j++;
    const a = i > 0 ? dirOf(t[i - 1]) : sos, b = j < n ? dirOf(t[j]) : sos;
    for (let k = i; k < j; k++) t[k] = a === b ? a : sos;
    i = j - 1;
  }
  const lv = t.map((k) => (e === 0 ? (k === "R" ? 1 : k === "AN" || k === "EN" ? 2 : 0) : (k === "L" || k === "EN" || k === "AN" ? 2 : 1)));
  const ord = chars.map((_, i) => i);
  for (let L = Math.max(0, ...lv); L >= 1; L--) {
    for (let i = 0; i < n; i++) if (lv[ord[i]] >= L) { let j = i; while (j < n && lv[ord[j]] >= L) j++; ord.splice(i, j - i, ...ord.slice(i, j).reverse()); i = j - 1; }
  }
  return ord;
}

export function RollingNumber({ value, stiffness = 260, damping = 24, format = (n) => String(n), style }) {
  const reduce = useReducedMotion();
  const rtl = useDir() === "rtl";
  const text = format(value);
  // by code point, so a digit outside the first plane (Adlam's, the mathematical ones) is one character, not two
  const chars = Array.from(text);
  const spring = reduce ? { duration: 0 } : { type: "spring", stiffness, damping };
  return (
    <span aria-label={text} style={{ display: "inline-flex", direction: "ltr", fontVariantNumeric: "tabular-nums", lineHeight: 1, ...style }}>
      <AnimatePresence mode="popLayout" initial={false}>
        {visualOrder(chars, rtl).map((i) => {
          const ch = chars[i];
          const key = chars.length - i;
          if (!isDigit(ch))
            return <motion.span key={"s" + key} layout aria-hidden style={{ display: "inline-block" }}>{ch}</motion.span>;
          const zero = zeroOf(ch);
          return (
            <motion.span key={key} layout aria-hidden initial={{ opacity: 0, y: "-0.6em" }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: "0.6em" }} transition={spring}
              style={{ display: "inline-block", height: "1em", overflow: "hidden" }}>
              <motion.span animate={{ y: `${-(ch.codePointAt(0) - zero)}em` }} transition={spring} style={{ display: "block" }}>
                {Array.from({ length: 10 }, (_, n) => <span key={n} style={{ display: "block", height: "1em" }}>{zero === 0x30 ? n : String.fromCodePoint(zero + n)}</span>)}
              </motion.span>
            </motion.span>
          );
        })}
      </AnimatePresence>
    </span>
  );
}
