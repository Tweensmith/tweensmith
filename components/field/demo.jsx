"use client";
// Field's sample: an invented product's "Create a workspace" form, for the gallery and the docs. They load this file
// beside the component, and the `demo` prop (with no children) then draws it. An app does not need this file: nothing
// in the component asks for it, and without it `demo` changes nothing.
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { registerStyles, useStyles } from "../_shared/theme.jsx";
import { useFieldStyles } from "../_shared/field.jsx";
import { Icon } from "../_shared/icons.jsx";
import { Button } from "../button/index.jsx";
import { Field, Fieldset, ErrorSummary } from "./index.jsx";

const DEMO_CSS = `
.ts-fld-demo{display:flex;flex-direction:column;gap:20px;width:100%;max-width:520px;margin:0 auto;font-family:var(--ts-font)}
.ts-fld-demo__box{box-sizing:border-box;min-height:48px;cursor:text}
.ts-fld-demo .ts-input{align-self:stretch}
.ts-fld-demo__prefix{flex:none;margin-right:-8px;font-size:15px;color:var(--ts-ink2);user-select:none}
.ts-fld-demo__select{all:unset;position:absolute;inset:0;display:block;box-sizing:border-box;width:100%;padding:0 40px 0 14px;border-radius:inherit;font-family:var(--ts-font);font-size:15px;line-height:48px;white-space:nowrap;text-overflow:ellipsis;color:var(--ts-ink);cursor:pointer;-webkit-appearance:none;appearance:none}
[data-ts-mode=dark] .ts-fld-demo__select{color-scheme:dark}
[data-ts-mode=light] .ts-fld-demo__select{color-scheme:light}
.ts-fld-demo__select:focus-visible{outline:none}
.ts-fld-demo__chev{position:absolute;right:14px;top:50%;margin-top:-8px;color:var(--ts-ink2);pointer-events:none}
.ts-fld-demo__count{font-family:var(--ts-font-mono);font-size:11px;font-variant-numeric:tabular-nums;color:var(--ts-ink2)}
.ts-fld-demo__count.is-over{color:var(--ts-danger)}
.ts-fld-demo__foot{display:flex;justify-content:flex-end}
@media (max-width:640px),(pointer:coarse){
  .ts-fld-demo__box{min-height:52px}
  .ts-fld-demo .ts-input,.ts-fld-demo__select,.ts-fld-demo__prefix{font-size:16px}
  .ts-fld-demo__select{line-height:52px}
}
`;
registerStyles("ts-field-demo", DEMO_CSS);

// ── Sample content (demo only): an invented product's "Create a workspace" form ──────────────────────────────────
const DEMO = {
  legend: "Workspace",
  description: "Where your team's projects and files live. You can rename it later in Settings.",
  slug: { label: "Workspace address", hint: "Lowercase letters, numbers and dashes.", prefix: "fernwork.example/", max: 32 },
  region: {
    label: "Data region",
    hint: "Where files are stored. This can't be changed later.",
    options: [["", "Choose a region"], ["fra", "Frankfurt, Germany"], ["dub", "Dublin, Ireland"], ["iad", "Virginia, United States"], ["syd", "Sydney, Australia"]],
  },
  seats: { label: "Seats", hint: "Billed monthly. Add more any time." },
  submit: "Create workspace",
  title: (n) => (n === 1 ? "1 thing to fix before you continue" : `${n} things to fix before you continue`),
  taken: ["studio", "design", "team"],
};
const AT_REST = { slug: "studio", region: "fra", seats: "5" };
const EMPTY = { slug: "", region: "", seats: "" };

function check(v) {
  const e = {};
  const s = v.slug.trim();
  if (!s) e.slug = "Choose an address for the workspace";
  else if (!/^[a-z0-9-]+$/.test(s)) e.slug = "Use only lowercase letters, numbers and dashes";
  else if (s.length > DEMO.slug.max) e.slug = `Keep the address under ${DEMO.slug.max} characters`;
  else if (DEMO.taken.includes(s)) e.slug = `${s} is taken. Try ${s}-north or another name`;
  if (!v.region) e.region = "Choose where the workspace's files are stored";
  const n = Number(v.seats);
  if (!v.seats.trim()) e.seats = "Enter how many seats you need";
  else if (!Number.isInteger(n) || n < 1 || n > 500) e.seats = "Seats must be a whole number from 1 to 500";
  return e;
}

const FieldDemo = forwardRef(function FieldDemo({ label, hint, error, required, disabled, layout, forceState, className, style, ...rest }, ref) {
  const sheetTag = useFieldStyles();
  const sheetTag2 = useStyles("ts-field-demo", DEMO_CSS);
  const base = useId();
  const slugId = base + "slug";
  const regionId = base + "region";
  const [values, setValues] = useState(forceState === "error" ? EMPTY : AT_REST);
  const [submitted, setSubmitted] = useState(true);
  const [asked, setAsked] = useState(false);   // the person has pressed submit: from then on the summary takes focus
  const [reveal, setReveal] = useState(0);
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  // the gallery's forced states: "error" shows every problem at once
  const firstForce = useRef(true);
  useEffect(() => {
    if (firstForce.current) { firstForce.current = false; return; }
    setValues(forceState === "error" ? EMPTY : AT_REST);
    setSubmitted(true);
  }, [forceState]);

  const errs = submitted ? check(values) : {};
  const summary = [
    errs.slug && { field: slugId, message: errs.slug },
    errs.region && { field: regionId, message: errs.region },
    errs.seats && { name: "seats", message: errs.seats },
  ].filter(Boolean);
  const off = disabled || forceState === "disabled";
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const submit = (e) => {
    e.preventDefault();
    if (off) return;
    setAsked(true);
    setSubmitted(true);
    setReveal((r) => r + 1);
    if (Object.keys(check(values)).length) return;
    setDone(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), 1800);
  };
  const slugError = error || errs.slug;
  // a press on the box around an input (its padding, the prefix) puts the caret in the input, as Text Field does
  const focusInput = (e) => { const i = e.currentTarget.querySelector("input"); if (i && e.target !== i && !i.disabled && !off) { e.preventDefault(); i.focus(); } };
  const over = values.slug.length > DEMO.slug.max;

  return (
    <>{sheetTag}{sheetTag2}<form ref={ref} className={"ts-fld-demo" + (className ? " " + className : "")} style={style} noValidate onSubmit={submit} aria-label="Create a workspace" {...rest}>
      <ErrorSummary errors={summary} title={DEMO.title} focusOnShow={asked} revealErrors={reveal} />
      <Fieldset legend={DEMO.legend} description={DEMO.description} disabled={off}>
        <Field id={slugId} label={label || DEMO.slug.label} hint={hint || DEMO.slug.hint} error={slugError} required layout={layout} revealErrors={reveal}
          labelAction={<span className={"ts-fld-demo__count" + (over ? " is-over" : "")} aria-hidden>{values.slug.length}/{DEMO.slug.max}</span>}>
          {(p) => (
            <div className={"ts-box ts-fld-demo__box" + (slugError ? " is-error" : "")} onMouseDown={focusInput}>
              <span className="ts-fld-demo__prefix" aria-hidden>{DEMO.slug.prefix}</span>
              <input {...p} className="ts-input" name="slug" value={values.slug} onChange={set("slug")} autoComplete="off" autoCapitalize="none" spellCheck={false} />
            </div>
          )}
        </Field>
        <Field id={regionId} label={DEMO.region.label} hint={DEMO.region.hint} error={errs.region} required={required} revealErrors={reveal}>
          {(p) => (
            <div className={"ts-box ts-fld-demo__box" + (errs.region ? " is-error" : "")}>
              <select {...p} className="ts-fld-demo__select" name="region" value={values.region} onChange={set("region")}>
                {DEMO.region.options.map(([v, t]) => <option key={v} value={v} disabled={!v}>{t}</option>)}
              </select>
              <Icon name="chevronDown" size={16} className="ts-fld-demo__chev" aria-hidden />
            </div>
          )}
        </Field>
        <Field label={DEMO.seats.label} hint={DEMO.seats.hint} error={errs.seats} layout="row" revealErrors={reveal}>
          {(p) => (
            <div className={"ts-box ts-fld-demo__box" + (errs.seats ? " is-error" : "")} onMouseDown={focusInput}>
              <input {...p} className="ts-input" name="seats" type="text" inputMode="numeric" value={values.seats} onChange={set("seats")} autoComplete="off" />
            </div>
          )}
        </Field>
      </Fieldset>
      <div className="ts-fld-demo__foot">
        <Button type="submit" label={DEMO.submit} success={done} disabled={off} />
      </div>
    </form></>
  );
});

// the component draws this when it is asked for its sample
Field.sample = FieldDemo;
