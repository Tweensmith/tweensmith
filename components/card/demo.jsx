"use client";
// Card's sample: a workspace settings column in one invented product, for the gallery and the docs. They load this
// file beside the component, and the `demo` prop then draws it. An app does not need this file: nothing in the
// component asks for it, and without it `demo` changes nothing.
import { forwardRef, useState } from "react";
import { registerStyles, useStyles } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";
import { Button } from "../button/index.jsx";
import { Switch } from "../switch/index.jsx";
import { Card, CardSection } from "./index.jsx";

const DEMO_CSS = `
/* the sample workspace column */
.ts-card-demo{display:flex;flex-direction:column;gap:16px;width:100%;max-width:520px}
.ts-card-demo__field{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 14px;border-radius:var(--ts-radius-md);background:var(--ts-surface2);box-shadow:inset 0 0 0 1px var(--ts-line)}
.ts-card-demo__field input{all:unset;display:block;align-self:stretch;flex:1;min-width:0;min-height:44px;font-size:15px;color:var(--ts-ink)}
.ts-card-demo__field:focus-within{box-shadow:inset 0 0 0 1.5px var(--ts-focus),0 0 0 4px color-mix(in srgb,var(--ts-focus) 16%,transparent)}
.ts-card-demo__suffix{font-family:var(--ts-font-mono);font-size:12px;color:var(--ts-ink2)}
.ts-card-demo__note{margin:0;font-size:13px;color:var(--ts-ink2)}
.ts-card-demo__list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px;font-size:14px;color:var(--ts-ink2)}
.ts-card-demo__list b{color:var(--ts-ink);font-weight:600;font-variant-numeric:tabular-nums}
.ts-card-demo__num{font-variant-numeric:tabular-nums;white-space:nowrap}
@media (max-width:640px),(pointer:coarse){.ts-card-demo__field input{font-size:16px}}
`;
registerStyles("ts-card-demo", DEMO_CSS);

// ── the sample: a workspace settings column in one invented product (shown only with `demo`) ──
const DemoColumn = forwardRef(function DemoColumn({ locale, props: p, className, style, attrs }, ref) {
  const sheetTag = useStyles("ts-card-demo", DEMO_CSS);
  const [name, setName] = useState("Kiteline Field Team");
  const [invite, setInvite] = useState(true);
  const [dangerOpen, setDangerOpen] = useState(false);
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" }).format(144);
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(Date.UTC(2026, 11, 1));
  const n = (v) => new Intl.NumberFormat(locale).format(v);
  const look = { surface: p.surface, tone: p.tone, density: p.density, disabled: p.disabled };
  const fs = p.forceState;
  return (
    <div ref={ref} className={"ts-card-demo" + (className ? " " + className : "")} style={style} {...attrs}>
      {sheetTag}
      <Card {...look} title={p.title || "Workspace"} description={p.description || "How Kiteline shows your team to the people you invite."} eyebrow={p.eyebrow || undefined}
        loading={p.loading} footerAlign={p.footerAlign === "end" ? "between" : p.footerAlign}
        forceState={fs === "loading" ? "loading" : undefined}
        footer={<><span className="ts-card-demo__note">Changes apply to all {n(12)} members.</span><Button size="sm" label="Save" disabled={p.disabled} /></>}>
        <CardSection title="Name" description="Shown on invites and shared notebooks.">
          <label className="ts-card-demo__field">
            <span className="ts-sr">Workspace name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} disabled={p.disabled} />
            <span className="ts-card-demo__suffix ts-card-demo__num" aria-hidden>{n(name.length)}/{n(40)}</span>
          </label>
        </CardSection>
        <CardSection title="Members can invite" description="Anyone in the workspace can add people. Owners still approve new seats."
          actions={<Switch showRow={false} aria-label="Members can invite" checked={invite} onChange={(v) => setInvite(v)} disabled={p.disabled} />} />
      </Card>
      <Card {...look} icon="layers" eyebrow="Billing" title="Team plan, 12 seats" href="#billing"
        description={<>Next invoice <span className="ts-card-demo__num">{money}</span> <span className="ts-card-demo__num">on {day}</span></>}
        selected={p.selected} forceState={fs === "hover" || fs === "focus" || fs === "selected" ? fs : undefined} />
      <Card {...look} title="Danger zone" description="Delete the workspace and everything in it." collapsible
        open={p.open !== undefined ? p.open : dangerOpen} onOpenChange={(v) => setDangerOpen(v)}
        footer={<Button size="sm" variant="danger-quiet" label="Delete workspace" icon={<Icon name="trash" size={15} />} disabled={p.disabled} />}>
        <ul className="ts-card-demo__list">
          <li><b>{n(48)}</b> notebooks and <b>{n(1204)}</b> notes, for every member</li>
          <li>Shared links stop working at once</li>
          <li>Owners can restore it for 30 days, then it is gone</li>
        </ul>
      </Card>
    </div>
  );
});

// the component draws this when it is asked for its sample
Card.sample = DemoColumn;
