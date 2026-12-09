"use client";
// List's sample: a depot's crew on shift with details and hours beside them, for the gallery and the docs. They load
// this file beside the component, and the `demo` prop (with no rows) then draws it. An app does not need this file:
// nothing in the component asks for it, and without it `demo` changes nothing.
import { forwardRef, useRef, useState } from "react";
import { registerStyles, useStyles, useLocale, useReducedMotion } from "../_shared/theme.jsx";
import { Avatar } from "../avatar/index.jsx";
import { Switch } from "../switch/index.jsx";
import { Badge } from "../badge/index.jsx";
import { List, DescriptionList } from "./index.jsx";

const DEMO_CSS = `
.ts-list-demo{container-type:inline-size;width:min(960px,100%);box-sizing:border-box;border-radius:calc(var(--ts-radius-lg) + 6px);background:var(--ts-bg);
  box-shadow:0 0 0 1px var(--ts-line),0 30px 70px -40px color-mix(in srgb,var(--ts-black) 45%,transparent);overflow:hidden;font-family:var(--ts-font);color:var(--ts-ink);text-align:left}
.ts-list-demo__bar{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 20px;box-sizing:border-box;box-shadow:inset 0 -1px 0 var(--ts-line)}
.ts-list-demo__mark{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:8px;background:var(--ts-accent);color:var(--ts-accent-ink);font-size:12px;font-weight:700}
.ts-list-demo__where{display:grid;gap:1px;min-width:0;flex:1}
.ts-list-demo__where b{font-size:15px;font-weight:650;letter-spacing:-0.015em}
.ts-list-demo__where span{font-size:13px;color:var(--ts-ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-list-demo__grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr)}
.ts-list-demo__crew{min-width:0;padding:16px 10px 18px;box-shadow:inset -1px 0 0 var(--ts-line)}
.ts-list-demo__eyebrow{margin:0 0 8px;padding-inline:12px;font-family:var(--ts-font-mono);font-size:11px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:var(--ts-ink3)}
.ts-list-demo__detail{min-width:0;min-height:660px;box-sizing:border-box;padding:20px 24px 24px;background:color-mix(in srgb,var(--ts-surface) 55%,transparent)}
.ts-list-demo__who{display:flex;align-items:center;gap:14px;min-width:0;margin:0 0 14px}
.ts-list-demo__who h3{margin:0;font-size:17px;font-weight:650;letter-spacing:-0.02em;line-height:1.25}
.ts-list-demo__who p{margin:2px 0 0;font-size:13px;color:var(--ts-ink2)}
.ts-list-demo__who>div{flex:1;min-width:0}
.ts-list-demo__week{margin:22px 0 0}
.ts-list-demo__week .ts-list-demo__eyebrow{padding:0;margin-bottom:4px}
@container (max-width:680px){
  .ts-list-demo__grid{grid-template-columns:minmax(0,1fr);max-height:620px;overflow-y:auto;overscroll-behavior:contain}
  .ts-list-demo__crew{padding:12px 6px 14px;box-shadow:inset 0 -1px 0 var(--ts-line)}
  .ts-list-demo__detail{min-height:0;padding:18px 16px 20px;scroll-margin-top:12px}
  .ts-list-demo__bar{padding:10px 16px}
}
`;
registerStyles("ts-list-demo", DEMO_CSS);

const CREW = [
  { id: "ines", name: "Ines Duarte", role: "Shift lead", hours: 8, shift: "06:00 to 14:00", phone: "+351 912 480 117", mail: "ines@northwind.example", started: "March 2019",
    week: 42.5, call: true, notes: "Holds the keys to the cold store and signs off the morning count. Covers dispatch on Thursdays when Mara is off, and has asked not to be put on a late close before an early open." },
  { id: "tomas", name: "Tomas Reyes", role: "Forklift operator", hours: 8, shift: "06:00 to 14:00", phone: "+351 913 207 561", mail: "tomas@northwind.example", started: "June 2021",
    week: 40, notes: "Certified on the reach truck up to the top racking. Trains new loaders on Mondays." },
  { id: "wren", name: "Wren Okafor", role: "Picker", hours: 8.5, shift: "08:00 to 16:30", phone: "+351 915 662 038", mail: "wren@northwind.example", started: "January 2024",
    week: 34, call: false, notes: "Fastest on the chilled aisle this month. Studying for the forklift ticket; pair with Tomas when the yard is quiet." },
  { id: "mara", name: "Mara Lind", role: "Dispatch", hours: 6, shift: "10:00 to 16:00", phone: "+351 916 734 920", mail: "mara@northwind.example", started: "September 2020",
    week: 30, notes: "Part time, Tuesday to Friday. Owns the carrier bookings for the Porto run." },
  { id: "joel", name: "Joel Hart", role: "Loader", hours: 8, shift: "14:00 to 22:00", phone: "+351 917 015 446", mail: "joel@northwind.example", started: "April 2023",
    week: 44, notes: "Closes the dock on late shifts and locks up. Back from leave this week." },
];

const Demo = forwardRef(function Demo({ className, style, rest, ordered, dividers, density, size, highlight, spring, label, disabled, as, forceState }, ref) {
  const sheetTag = useStyles("ts-list-demo", DEMO_CSS);
  const locale = useLocale();
  const reduce = useReducedMotion();
  const [sel, setSel] = useState("ines");
  const [onCall, setOnCall] = useState(() => Object.fromEntries(CREW.filter((c) => c.call !== undefined).map((c) => [c.id, c.call])));
  const box = useRef(null);
  const detail = useRef(null);
  const setBox = (el) => { box.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };
  const num = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const hrs = (h) => `${num.format(h)} h`;
  const short = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const p = CREW.find((c) => c.id === sel) ?? CREW[0];
  const callOn = !!onCall[p.id];

  const open = (id) => {
    setSel(id);
    // at phone width the details sit under the list: bring them up
    const b = box.current, d = detail.current;
    if (b && d && b.offsetWidth < 680) requestAnimationFrame(() => d.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }));
  };

  const items = CREW.map((c) => ({
    id: c.id,
    leading: <Avatar name={c.name} size={size === "lg" ? "lg" : size === "sm" ? "sm" : "md"} aria-hidden="true" />,
    title: c.name,
    description: c.role,
    meta: `${short.format(c.hours)} h`,
    current: c.id === sel,
    onPress: () => open(c.id),
    trailing: onCall[c.id] !== undefined
      ? <Switch size="sm" aria-label={`On call: ${c.name}`} checked={!!onCall[c.id]} onChange={(v) => setOnCall((o) => ({ ...o, [c.id]: v }))} disabled={disabled || forceState === "disabled"} />
      : undefined,
  }));

  return (
    <div ref={setBox} className={"ts-list-demo" + (className ? " " + className : "")} style={style} {...rest}>
      {sheetTag}
      <div className="ts-list-demo__bar">
        <span className="ts-list-demo__mark" aria-hidden="true">N</span>
        <div className="ts-list-demo__where"><b>Lisbon depot</b><span>Tuesday 25 November</span></div>
      </div>
      <div className="ts-list-demo__grid">
        <div className="ts-list-demo__crew">
          <p className="ts-list-demo__eyebrow" aria-hidden="true">On shift today</p>
          <List
            items={items}
            label={label || "On shift today"}
            ordered={ordered}
            dividers={dividers}
            density={density}
            size={size}
            highlight={highlight}
            spring={spring}
            disabled={disabled}
            as={as}
            forceState={forceState}
          />
        </div>
        <section ref={detail} className="ts-list-demo__detail" aria-labelledby={`ts-list-demo-${p.id}`}>
          <div className="ts-list-demo__who">
            <Avatar name={p.name} size="lg" aria-hidden="true" />
            <div>
              <h3 id={`ts-list-demo-${p.id}`}>{p.name}</h3>
              <p>{p.role}</p>
            </div>
            {callOn && <Badge tone="success" size="sm" dot>On call</Badge>}
          </div>
          <DescriptionList
            label={`${p.name}, details`}
            items={[
              { term: "Role", value: p.role },
              { term: "Shift", value: `Today, ${p.shift}` },
              { term: "On call", value: onCall[p.id] === undefined ? "Not on the rota" : callOn ? "Yes, until 22:00" : "No" },
              { term: "Phone", value: p.phone },
              { term: "Email", value: p.mail },
              { term: "Started", value: p.started },
              { term: "Notes", value: p.notes },
            ]}
          />
          <div className="ts-list-demo__week">
            <p className="ts-list-demo__eyebrow" aria-hidden="true">This week</p>
            <DescriptionList
              label={`${p.name}, hours this week`}
              align="between"
              stackBelow={0}
              items={[
                { term: "Hours worked", value: hrs(p.week) },
                { term: "Overtime", hint: "Past 40 h, paid at time and a half", value: hrs(Math.max(0, p.week - 40)) },
                { term: "Paid hours", value: hrs(p.week + Math.max(0, p.week - 40) * 0.5), total: true },
              ]}
            />
          </div>
        </section>
      </div>
    </div>
  );
});

// the component draws this when it is asked for its sample
List.sample = Demo;
