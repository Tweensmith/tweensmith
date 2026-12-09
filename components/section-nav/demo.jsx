"use client";
// Section Nav's sample: a workspace settings page whose column scrolls inside its own box, for the gallery and the
// docs. They load this file beside the component, and the `demo` prop (with no items) then draws it. An app does not
// need this file: nothing in the component asks for it, and without it `demo` changes nothing.
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { registerStyles, useStyles, useIsoLayoutEffect } from "../_shared/theme.jsx";
import { Button } from "../button/index.jsx";
import { Switch } from "../switch/index.jsx";
import { TextField } from "../text-field/index.jsx";
import { SegmentedControl } from "../segmented-control/index.jsx";
import { Avatar } from "../avatar/index.jsx";
import { SectionNav } from "./index.jsx";

const DEMO_CSS = `
.ts-snav-demo{--demo-h:600px;width:min(1040px,100%);height:var(--demo-h);box-sizing:border-box;display:grid;grid-template-rows:auto minmax(0,1fr);
  border-radius:calc(var(--ts-radius-lg) + 6px);background:var(--ts-bg);box-shadow:0 0 0 1px var(--ts-line),0 30px 70px -40px color-mix(in srgb,var(--ts-black) 45%,transparent);
  overflow:hidden;isolation:isolate;font-family:var(--ts-font);color:var(--ts-ink);text-align:left}
.ts-snav-demo__bar{display:flex;align-items:center;gap:10px;min-width:0;height:52px;padding:0 20px;box-shadow:inset 0 -1px 0 var(--ts-line)}
.ts-snav-demo__mark{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:7px;background:var(--ts-accent);color:var(--ts-accent-ink);font-size:12px;font-weight:700}
.ts-snav-demo__bar b{font-size:14px;font-weight:650;white-space:nowrap}
.ts-snav-demo__bar span{font-size:14px;color:var(--ts-ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ts-snav-demo__body{display:grid;grid-template-columns:208px minmax(0,1fr);min-height:0}
.ts-snav-demo__side{padding:76px 12px 24px 24px;min-width:0}
.ts-snav-demo__col{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:22px 28px 28px 12px;scrollbar-width:thin}
.ts-snav-demo__col:focus-visible{outline:2px solid var(--ts-focus);outline-offset:-4px}
.ts-snav-demo__h1{margin:0 0 4px;font-size:22px;font-weight:700;letter-spacing:-0.025em}
.ts-snav-demo__intro{margin:0 0 20px;font-size:14px;line-height:1.5;color:var(--ts-ink2);max-width:52ch}
.ts-snav-demo__sec{margin:0 0 16px;padding:20px;border-radius:var(--ts-radius-lg);background:var(--ts-surface);box-shadow:inset 0 0 0 1px var(--ts-line);scroll-margin-top:16px}
.ts-snav-demo__sec:last-child{margin-bottom:0}
.ts-snav-demo__sec[data-tone=danger]{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ts-danger) 34%,var(--ts-line))}
.ts-snav-demo__sec[data-tone=danger] h3{color:var(--ts-danger)}
.ts-snav-demo__sec h3{margin:0 0 4px;font-size:16px;font-weight:650;letter-spacing:-0.015em}
.ts-snav-demo__sub{scroll-margin-top:16px;padding-top:18px;margin-top:18px;box-shadow:inset 0 1px 0 var(--ts-line)}
.ts-snav-demo__sub h4{margin:0 0 4px;font-size:14px;font-weight:600}
.ts-snav-demo__lead{margin:0 0 16px;font-size:13px;line-height:1.5;color:var(--ts-ink2)}
.ts-snav-demo__sec h3:focus,.ts-snav-demo__sub h4:focus{outline:none}
.ts-snav-demo__sec h3:focus-visible,.ts-snav-demo__sub h4:focus-visible{outline:2px solid var(--ts-focus);outline-offset:4px;border-radius:4px}
.ts-snav-demo__grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.ts-snav-demo__logo{display:flex;align-items:center;gap:14px;margin:0 0 16px}
.ts-snav-demo__logo p{margin:0;display:grid;gap:2px;font-size:13px;color:var(--ts-ink2)}
.ts-snav-demo__logo b{font-size:14px;font-weight:600;color:var(--ts-ink)}
.ts-snav-demo__people{margin:0 0 14px;padding:0;list-style:none}
.ts-snav-demo__person{display:flex;align-items:center;gap:12px;min-height:48px;box-shadow:inset 0 -1px 0 var(--ts-line)}
.ts-snav-demo__person:last-child{box-shadow:none}
.ts-snav-demo__person p{flex:1;min-width:0;margin:0;display:grid;gap:1px;font-size:13px;color:var(--ts-ink2)}
.ts-snav-demo__person b{font-size:14px;font-weight:550;color:var(--ts-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-snav-demo__role{flex:none;font-size:13px;color:var(--ts-ink2)}
/* a column, not a grid: Safari keeps a grid's rows at the height they had when the box was first laid out narrow */
.ts-snav-demo__rows{display:flex;flex-direction:column}
.ts-snav-demo__rows>*{padding:6px 0}
.ts-snav-demo__field{display:grid;gap:8px;margin:6px 0 4px;font-size:13px;color:var(--ts-ink2)}
.ts-snav-demo__plan{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:0 0 14px}
.ts-snav-demo__plan b{font-size:22px;font-weight:650;letter-spacing:-0.02em;font-variant-numeric:tabular-nums}
.ts-snav-demo__plan span{font-size:13px;color:var(--ts-ink2)}
.ts-snav-demo__danger{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.ts-snav-demo__danger p{margin:0;font-size:13px;line-height:1.5;color:var(--ts-ink2);max-width:46ch}
.ts-snav-demo[data-narrow]{--demo-h:680px}
.ts-snav-demo[data-narrow] .ts-snav-demo__bar{padding:0 16px}
.ts-snav-demo[data-narrow] .ts-snav-demo__body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
.ts-snav-demo[data-narrow] .ts-snav-demo__side{padding:2px 8px 0}
.ts-snav-demo[data-narrow] .ts-snav-demo__col{padding:18px 16px 20px}
.ts-snav-demo[data-narrow] .ts-snav-demo__grid{grid-template-columns:minmax(0,1fr)}
.ts-snav-demo[data-narrow] .ts-snav-demo__sec{padding:16px}
`;
registerStyles("ts-section-nav-demo", DEMO_CSS);

const MEMBERS = [
  { name: "Ines Duarte", mail: "ines@northwind.example", role: "Owner" },
  { name: "Tomas Reyes", mail: "tomas@northwind.example", role: "Scheduler" },
  { name: "Wren Okafor", mail: "wren@northwind.example", role: "Member" },
];
const INVITES = [
  { name: "Mara Lind", mail: "mara@northwind.example", role: "Invited" },
  { name: "Joel Hart", mail: "joel@northwind.example", role: "Invited" },
  { name: "Priya Nair", mail: "priya@northwind.example", role: "Invited" },
];
const PLANS = { starter: ["Starter", "$6"], team: ["Team", "$12"], business: ["Business", "$20"] };

const Demo = forwardRef(function Demo({ className, style, rest, orientation, spring, label, disabled, focusTarget, offset, value, defaultValue, onValueChange, forceState }, ref) {
  const sheetTag = useStyles("ts-section-nav-demo", DEMO_CSS);
  const uid = useId().replace(/[^\w-]/g, "");
  const id = (s) => `ts-snav-${uid}-${s}`;
  const box = useRef(null);
  const col = useRef(null);
  const [narrow, setNarrow] = useState(false);
  const [invited, setInvited] = useState(0);
  const [plan, setPlan] = useState("team");
  const [leaving, setLeaving] = useState(false);
  const setBox = (el) => { box.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };
  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const check = () => setNarrow(el.offsetWidth < 640);
    check();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // the gallery's "active": the column part-way between Team and Schedule rules, so the marker sits between them
  const wasActive = useRef(false);
  useEffect(() => {
    const c = col.current;
    if (!c) return;
    if (forceState !== "active") { if (wasActive.current) c.scrollTop = 0; wasActive.current = false; return; }
    wasActive.current = true;
    const at = (s) => { const el = document.getElementById(id(s)); return el.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0); };
    c.scrollTop = (at("team") + at("schedule")) / 2;
  }, [forceState, narrow]);

  const items = [
    { id: id("profile"), label: "Profile" },
    { id: id("team"), label: "Team" },
    { id: id("schedule"), label: "Schedule rules", children: [{ id: id("hours"), label: "Working hours" }, { id: id("timeoff"), label: "Time off" }] },
    { id: id("notifications"), label: "Notifications" },
    { id: id("billing"), label: "Billing" },
    { id: id("danger"), label: "Danger zone" },
  ];
  const people = [...MEMBERS, ...INVITES.slice(0, invited)];
  const seats = people.length;
  const [planName, perSeat] = PLANS[plan];

  return (
    <div ref={setBox} className={"ts-snav-demo" + (className ? " " + className : "")} style={style} data-narrow={narrow ? "" : undefined} {...rest}>
      {sheetTag}
      <div className="ts-snav-demo__bar">
        <span className="ts-snav-demo__mark" aria-hidden="true">N</span>
        <b>Northwind</b>
        <span>Workspace settings</span>
      </div>
      <div className="ts-snav-demo__body">
        <div className="ts-snav-demo__side">
          <SectionNav
            items={items}
            orientation={narrow ? "horizontal" : orientation}
            scroller={col}
            offset={offset}
            hash={false}
            focusTarget={focusTarget}
            value={value}
            defaultValue={defaultValue}
            onValueChange={onValueChange}
            spring={spring}
            label={label === "On this page" ? "Settings sections" : label}
            disabled={disabled}
            as="nav"
            forceState={forceState}
          />
        </div>
        <div ref={col} className="ts-snav-demo__col" tabIndex={0} role="region" aria-label="Settings">
          <h2 className="ts-snav-demo__h1">Workspace settings</h2>
          <p className="ts-snav-demo__intro">Changes save as you make them and apply to everyone in Northwind.</p>

          <section id={id("profile")} className="ts-snav-demo__sec" aria-labelledby={id("profile-h")}>
            <h3 id={id("profile-h")}>Profile</h3>
            <p className="ts-snav-demo__lead">How the workspace appears to the people you schedule.</p>
            <div className="ts-snav-demo__logo">
              <Avatar name="Northwind" size="lg" shape="rounded" />
              <p><b>Northwind Logistics</b>Shown on rotas, swap requests and emails</p>
            </div>
            <div className="ts-snav-demo__grid">
              <TextField label="Workspace name" labelPlacement="above" type="text" icon="none" validate="none" showSuccess={false} maxWidth={0} defaultValue="Northwind Logistics" />
              <TextField label="Workspace address" labelPlacement="above" type="text" icon="none" validate="none" showSuccess={false} maxWidth={0} defaultValue="northwind" hint="northwind.rota.example" />
            </div>
          </section>

          <section id={id("team")} className="ts-snav-demo__sec" aria-labelledby={id("team-h")}>
            <h3 id={id("team-h")}>Team</h3>
            <p className="ts-snav-demo__lead">{seats} people can see the rota. Schedulers can publish it.</p>
            <ul className="ts-snav-demo__people">
              {people.map((m) => (
                <li key={m.mail} className="ts-snav-demo__person">
                  <Avatar name={m.name} size="sm" />
                  <p><b>{m.name}</b>{m.mail}</p>
                  <span className="ts-snav-demo__role">{m.role}</span>
                </li>
              ))}
            </ul>
            <Button variant="secondary" size="sm" label="Invite people" disabled={invited >= INVITES.length} onClick={() => setInvited((n) => Math.min(INVITES.length, n + 1))} />
          </section>

          <section id={id("schedule")} className="ts-snav-demo__sec" aria-labelledby={id("schedule-h")}>
            <h3 id={id("schedule-h")}>Schedule rules</h3>
            <p className="ts-snav-demo__lead">What a shift may look like before anyone can publish it.</p>
            <div id={id("hours")} className="ts-snav-demo__sub">
              <h4>Working hours</h4>
              <div className="ts-snav-demo__rows">
                <div className="ts-snav-demo__field">
                  <span>Week starts on</span>
                  <SegmentedControl label="Week starts on" size="sm" options={["Monday", "Sunday"]} defaultValue="Monday" />
                </div>
                <Switch label="Allow weekend shifts" description="Saturday and Sunday appear on the rota." bordered={false} maxWidth={0} defaultChecked />
                <Switch label="Warn after 10 hours" description="A shift longer than this asks for a second look." bordered={false} maxWidth={0} defaultChecked />
                <Switch label="Eleven hours between shifts" description="Blocks a close followed by an early open." bordered={false} maxWidth={0} />
              </div>
            </div>
            <div id={id("timeoff")} className="ts-snav-demo__sub">
              <h4>Time off</h4>
              <div className="ts-snav-demo__rows">
                <Switch label="A manager approves requests" bordered={false} maxWidth={0} defaultChecked />
                <div className="ts-snav-demo__field">
                  <span>Notice needed</span>
                  <SegmentedControl label="Notice needed" size="sm" options={["1 day", "3 days", "1 week"]} defaultValue="3 days" />
                </div>
              </div>
            </div>
          </section>

          <section id={id("notifications")} className="ts-snav-demo__sec" aria-labelledby={id("notifications-h")}>
            <h3 id={id("notifications-h")}>Notifications</h3>
            <p className="ts-snav-demo__lead">What reaches the team by email. Each person can turn these down for themselves.</p>
            <div className="ts-snav-demo__rows">
              <Switch label="Shift changes" description="When a published shift moves or is cancelled." bordered={false} maxWidth={0} defaultChecked />
              <Switch label="Swap requests" description="When someone offers or asks for a swap." bordered={false} maxWidth={0} defaultChecked />
              <Switch label="Weekly summary" description="Monday morning: hours worked and open shifts." bordered={false} maxWidth={0} />
            </div>
          </section>

          <section id={id("billing")} className="ts-snav-demo__sec" aria-labelledby={id("billing-h")}>
            <h3 id={id("billing-h")}>Billing</h3>
            <div className="ts-snav-demo__plan">
              <b>{planName}</b>
              <span>{perSeat} a seat each month, {seats} seats</span>
            </div>
            <SegmentedControl label="Plan" size="sm" options={[{ value: "starter", label: "Starter" }, { value: "team", label: "Team" }, { value: "business", label: "Business" }]} value={plan} onChange={(v) => setPlan(v)} />
          </section>

          <section id={id("danger")} className="ts-snav-demo__sec" data-tone="danger" aria-labelledby={id("danger-h")}>
            <h3 id={id("danger-h")}>Danger zone</h3>
            <div className="ts-snav-demo__danger">
              <p>{leaving ? "Northwind will be deleted in 30 days. Restore it any time before then." : "Deleting removes every rota, request and member after 30 days."}</p>
              {leaving
                ? <Button variant="secondary" size="sm" label="Restore workspace" onClick={() => setLeaving(false)} />
                : <Button variant="danger-quiet" size="sm" label="Delete workspace" onClick={() => setLeaving(true)} />}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
});

// the component draws this when it is asked for its sample
SectionNav.sample = Demo;
