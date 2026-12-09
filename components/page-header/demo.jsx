"use client";
// Page Header's sample: a Northwind depot page around the header, for the gallery and the docs. They load this file
// beside the component, and the `demo` prop then draws it. An app does not need this file: nothing in the component
// asks for it, and without it `demo` draws the header from its own props.
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { registerStyles, useStyles } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";
import { Button } from "../button/index.jsx";
import { ButtonGroup } from "../button-group/index.jsx";
import { Breadcrumbs } from "../breadcrumbs/index.jsx";
import { Badge } from "../badge/index.jsx";
import { Tabs } from "../tabs/index.jsx";
import { Card } from "../card/index.jsx";
import { Avatar } from "../avatar/index.jsx";
import { Progress } from "../progress/index.jsx";
import { Switch } from "../switch/index.jsx";
import { PageHeader } from "./index.jsx";

const DEMO_CSS = `
.ts-phead-demo{width:min(1040px,100%);height:640px;box-sizing:border-box;border-radius:calc(var(--ts-radius-lg) + 6px);background:var(--ts-bg);
  box-shadow:0 0 0 1px var(--ts-line),0 30px 70px -40px color-mix(in srgb,var(--ts-black) 45%,transparent);overflow:hidden;isolation:isolate;
  font-family:var(--ts-font);color:var(--ts-ink);text-align:start;container:ts-phead-demo / inline-size}
.ts-phead-demo__scroll{height:100%;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin}
.ts-phead-demo__scroll:focus-visible{outline:2px solid var(--ts-focus);outline-offset:-3px}
.ts-phead-demo__app{position:sticky;top:0;z-index:8;display:flex;align-items:center;gap:10px;height:56px;box-sizing:border-box;padding:0 20px;background:var(--ts-bg);box-shadow:inset 0 -1px 0 var(--ts-line)}
.ts-phead-demo__mark{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:8px;background:var(--ts-accent);color:var(--ts-accent-ink);font-size:12px;font-weight:700}
.ts-phead-demo__app b{font-size:14px;font-weight:650;white-space:nowrap}
.ts-phead-demo__app span{font-size:14px;color:var(--ts-ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ts-phead-demo__grow{flex:1 1 0}
.ts-phead-demo .ts-phead{--ts-page-header-pad-x:28px}
.ts-phead-demo__body{display:grid;grid-template-columns:minmax(0,1fr);gap:22px;padding:24px 28px 36px}
.ts-phead-demo__body:focus-visible{outline:2px solid var(--ts-focus);outline-offset:-4px}
.ts-phead-demo__cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.ts-phead-demo__big{display:flex;align-items:baseline;gap:8px;margin:2px 0 12px}
.ts-phead-demo__big b{font-size:30px;font-weight:680;letter-spacing:-0.03em;font-variant-numeric:tabular-nums}
.ts-phead-demo__big span{font-size:14px;color:var(--ts-ink2)}
.ts-phead-demo__note{margin:0 0 12px;font-size:14px;line-height:1.5;color:var(--ts-ink2)}
.ts-phead-demo__h2{margin:0 0 8px;font-size:16px;font-weight:650;letter-spacing:-0.015em}
.ts-phead-demo__table{width:100%;border-collapse:collapse;font-size:14px}
.ts-phead-demo__table td{overflow:hidden;text-overflow:ellipsis}
.ts-phead-demo__table th{padding:0 10px 8px;font-size:12px;font-weight:600;color:var(--ts-ink2);text-align:start;box-shadow:inset 0 -1px 0 var(--ts-line)}
.ts-phead-demo__table td{padding:12px 10px;box-shadow:inset 0 -1px 0 var(--ts-line);vertical-align:middle}
.ts-phead-demo__table th:first-child,.ts-phead-demo__table td:first-child{padding-inline-start:0}
.ts-phead-demo__time{font-variant-numeric:tabular-nums;color:var(--ts-ink2);white-space:nowrap}
.ts-phead-demo__who{display:flex;align-items:center;gap:10px;min-width:0}
.ts-phead-demo__who b{font-weight:560;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ts-phead-demo__people{margin:0;padding:0;list-style:none}
.ts-phead-demo__people li{display:flex;align-items:center;gap:12px;min-height:52px;box-shadow:inset 0 -1px 0 var(--ts-line)}
.ts-phead-demo__people p{flex:1;min-width:0;margin:0;display:grid;font-size:13px;color:var(--ts-ink2)}
.ts-phead-demo__people p b{font-size:14px;font-weight:560;color:var(--ts-ink)}
.ts-phead-demo__rows{display:grid;gap:4px;max-width:560px}
@container ts-phead-demo (max-width:640px){
  .ts-phead-demo .ts-phead{--ts-page-header-pad-x:16px}
  .ts-phead-demo__app{padding:0 16px}
  .ts-phead-demo__body{padding:18px 16px 28px}
  .ts-phead-demo__cards{grid-template-columns:minmax(0,1fr)}
  .ts-phead-demo__role{display:none}
  .ts-phead-demo__table{table-layout:fixed;font-size:14px}
  .ts-phead-demo__who>:first-child{display:none}
}
`;
registerStyles("ts-page-header-demo", DEMO_CSS);

const TODAY = [
  { id: "t1", time: "06:00–14:00", who: "Amara Okafor", role: "Dispatch", status: "On shift" },
  { id: "t2", time: "06:00–14:00", who: "Tomás Ruiz", role: "Warehouse", status: "On shift" },
  { id: "t3", time: "07:00–15:00", who: "Lena Fischer", role: "Front desk", status: "On shift" },
  { id: "t4", time: "08:00–16:00", who: "Priya Nair", role: "Support", status: "On shift" },
  { id: "t5", time: "10:00–18:00", who: "Jonah Bell", role: "Warehouse", status: "Late" },
  { id: "t6", time: "14:00–22:00", who: "Inês Duarte", role: "Dispatch", status: "Starts 14:00" },
  { id: "t7", time: "14:00–22:00", who: "Wren Okafor", role: "Warehouse", status: "Starts 14:00" },
  { id: "t8", time: "22:00–06:00", who: "Mara Lind", role: "Night watch", status: "Starts 22:00" },
];
const WEEK = [
  ["Mon", "06:00–14:00", "Amara Okafor", "Dispatch"], ["Mon", "14:00–22:00", "Inês Duarte", "Dispatch"], ["Tue", "06:00–14:00", "Tomás Ruiz", "Warehouse"],
  ["Tue", "10:00–18:00", "Jonah Bell", "Warehouse"], ["Wed", "07:00–15:00", "Lena Fischer", "Front desk"], ["Wed", "22:00–06:00", "Mara Lind", "Night watch"],
  ["Thu", "08:00–16:00", "Priya Nair", "Support"], ["Thu", "14:00–22:00", "Wren Okafor", "Warehouse"], ["Fri", "06:00–14:00", "Amara Okafor", "Dispatch"],
  ["Fri", "14:00–22:00", "Joel Hart", "Warehouse"], ["Sat", "08:00–14:00", "Lena Fischer", "Front desk"], ["Sun", "08:00–14:00", "Tomás Ruiz", "Warehouse"],
];
const PEOPLE = [
  ["Amara Okafor", "Dispatch lead"], ["Tomás Ruiz", "Warehouse"], ["Lena Fischer", "Front desk"], ["Priya Nair", "Support"], ["Jonah Bell", "Warehouse"],
  ["Inês Duarte", "Dispatch"], ["Wren Okafor", "Warehouse"], ["Mara Lind", "Night watch"], ["Joel Hart", "Warehouse"],
];
const TABS = [{ id: "overview", label: "Overview" }, { id: "shifts", label: "Shifts" }, { id: "people", label: "People", badge: 15 }, { id: "settings", label: "Settings" }];

const Demo = forwardRef(function Demo({ title, description, level, sticky, keepAfter, divider, size, onCondenseChange, label, forceState, className, style, rest }, ref) {
  const sheetTag = useStyles("ts-page-header-demo", DEMO_CSS);
  const uid = useId().replace(/[^\w-]/g, "");
  const box = useRef(null);
  const headRef = useRef(null);
  const seq = useRef(0);
  const [tab, setTab] = useState("overview");
  const [rows, setRows] = useState(TODAY);
  const [archived, setArchived] = useState(false);
  const [filled, setFilled] = useState(false);
  const [said, setSaid] = useState("");
  const open = rows.filter((r) => r.open).length + (filled ? 0 : 3);
  const onShift = rows.filter((r) => r.status === "On shift").length;

  // the gallery's states: active = half-way through the fold, focus = folded with an action's ring showing
  const forced = useRef(false);
  useEffect(() => {
    const sc = box.current, h = headRef.current;
    if (!sc || !h) return;
    if (forceState !== "active" && forceState !== "focus") { if (forced.current) sc.scrollTop = 0; forced.current = false; return; }
    forced.current = true;
    // the header measures itself once its scroller is known (a frame or two after mounting): wait for it
    let raf = 0, tries = 0;
    const go = () => {
      if (!h.hasAttribute("data-ready") && tries++ < 30) { raf = requestAnimationFrame(go); return; }
      const D = parseFloat(h.style.getPropertyValue("--ph-give")) || 0;
      const s0 = 0;   // the header sits right under the 56px app bar, so its top meets the line at once
      sc.scrollTop = forceState === "active" ? s0 + D / 2 : s0 + D + 120;
    };
    go();
    return () => cancelAnimationFrame(raf);
  }, [forceState]);

  const act = {
    add: () => { const id = "n" + ++seq.current; setRows((r) => [{ id, time: "10:00–16:00", who: "Open shift", role: "Dispatch", status: "Open", open: true }, ...r]); setSaid("Open shift added today at 10:00."); },
    exp: () => setSaid(`${rows.length} shifts exported as CSV.`),
    print: () => setSaid("Today's rota for Lisbon sent to the printer."),
    archive: () => { setArchived((a) => !a); setSaid(archived ? "Lisbon depot restored." : "Lisbon depot archived. It is read only now."); },
  };

  const name = (n) => <span className="ts-phead-demo__who"><Avatar name={n} size="sm" /><b>{n}</b></span>;
  const panelId = (t) => `${uid}-panel-${t.id}`;

  return (
    <div ref={ref} className={"ts-phead-demo" + (className ? " " + className : "")} style={style} {...rest}>
      {sheetTag}
      <div ref={box} className="ts-phead-demo__scroll" tabIndex={0} role="region" aria-label="Lisbon depot page">
        <div className="ts-phead-demo__app">
          <span className="ts-phead-demo__mark" aria-hidden="true">N</span>
          <b>Northwind</b>
          <span>Operations</span>
          <span className="ts-phead-demo__grow" />
          <Avatar name="Inês Duarte" size="sm" />
        </div>
        <PageHeader
          ref={headRef}
          title={title || "Lisbon depot"}
          description={description || (archived ? "Rua do Açúcar 14, Marvila · archived today, read only" : `Rua do Açúcar 14, Marvila · ${onShift} people on shift now`)}
          before={<Breadcrumbs items={[{ label: "Depots", onClick: (e) => { e?.preventDefault?.(); setSaid("The list of depots would open here."); } }, { label: "Lisbon" }]} />}
          meta={archived ? <Badge tone="neutral" size="sm">Archived</Badge> : <Badge tone="success" size="sm" dot>Open</Badge>}
          actions={
            <ButtonGroup label="Depot actions" forceState={forceState === "focus" ? "focus" : undefined}>
              <Button key="new" variant="primary" priority={2} disabled={archived || undefined} icon={<Icon name="plus" size={16} stroke={2.2} />} onClick={act.add}>New shift</Button>
              <Button key="export" icon={<Icon name="download" size={16} />} onClick={act.exp}>Export</Button>
              <Button key="print" icon={<Icon name="doc" size={16} />} onClick={act.print}>Print</Button>
              <Button key="archive" icon={<Icon name={archived ? "refresh" : "archive"} size={16} />} onClick={act.archive}>{archived ? "Restore" : "Archive"}</Button>
            </ButtonGroup>
          }
          after={<Tabs label="Depot sections" tabs={TABS} value={tab} onChange={(id) => setTab(id)} panelId={panelId} />}
          level={level}
          sticky={sticky}
          offset={56}
          scroller={box}
          keepAfter={keepAfter}
          divider={divider}
          size={size}
          onCondenseChange={onCondenseChange}
          label={label}
          as="header"
        />
        <div className="ts-phead-demo__body" role="tabpanel" id={panelId({ id: tab })} aria-labelledby={panelId({ id: tab }) + "-tab"} tabIndex={0}>
          {tab === "overview" && (
            <>
              <div className="ts-phead-demo__cards">
                <Card title="On shift now" titleAs="h2" appear={false} density="compact">
                  <div className="ts-phead-demo__big"><b>{onShift}</b><span>of 15 scheduled today</span></div>
                  <Progress value={Math.round((onShift / 15) * 100)} label="Today's cover" width="100%" showValue={false} />
                </Card>
                <Card title="Open shifts this week" titleAs="h2" appear={false} density="compact">
                  <div className="ts-phead-demo__big"><b>{open}</b><span>{open === 1 ? "shift" : "shifts"} without anyone</span></div>
                  <p className="ts-phead-demo__note">{filled ? "The weekend is covered." : "Saturday 10:00, Sunday 07:00 and Sunday 15:00."}</p>
                  <Button variant="secondary" size="sm" disabled={filled || archived || undefined} onClick={() => { setFilled(true); setSaid("Weekend shifts offered to the team."); }}>Offer to the team</Button>
                </Card>
              </div>
              <section aria-labelledby={uid + "-today"}>
                <h3 className="ts-phead-demo__h2" id={uid + "-today"}>Today's shifts</h3>
                <table className="ts-phead-demo__table">
                  <thead><tr><th scope="col">Time</th><th scope="col">Person</th><th scope="col" className="ts-phead-demo__role">Role</th><th scope="col">Status</th></tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="ts-phead-demo__time">{r.time}</td>
                        <td>{r.open ? <b>Open shift</b> : name(r.who)}</td>
                        <td className="ts-phead-demo__role">{r.role}</td>
                        <td><Badge size="sm" tone={r.open ? "warning" : r.status === "On shift" ? "success" : r.status === "Late" ? "danger" : "neutral"}>{r.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}
          {tab === "shifts" && (
            <table className="ts-phead-demo__table">
              <caption className="ts-sr">Shifts this week at Lisbon</caption>
              <thead><tr><th scope="col">Day</th><th scope="col">Time</th><th scope="col">Person</th><th scope="col" className="ts-phead-demo__role">Role</th></tr></thead>
              <tbody>{WEEK.map((w, i) => <tr key={i}><td>{w[0]}</td><td className="ts-phead-demo__time">{w[1]}</td><td>{name(w[2])}</td><td className="ts-phead-demo__role">{w[3]}</td></tr>)}</tbody>
            </table>
          )}
          {tab === "people" && (
            <ul className="ts-phead-demo__people" aria-label="People at Lisbon">
              {PEOPLE.map(([n, r]) => <li key={n}><Avatar name={n} size="sm" /><p><b>{n}</b>{r}</p></li>)}
            </ul>
          )}
          {tab === "settings" && (
            <div className="ts-phead-demo__rows">
              <Switch label="Swaps need a manager" description="A swap between two people waits for approval." bordered={false} defaultChecked />
              <Switch label="Warn after 10 hours" description="A shift longer than this asks for a second look." bordered={false} defaultChecked />
              <Switch label="Night shifts" description="Show 22:00–06:00 on the rota." bordered={false} defaultChecked />
              <Switch label="Weekly summary by email" description="Monday morning: hours worked and open shifts." bordered={false} />
            </div>
          )}
        </div>
        <span className="ts-sr" aria-live="polite">{said}</span>
      </div>
    </div>
  );
});

// the component draws this when it is asked for its sample
PageHeader.sample = Demo;
