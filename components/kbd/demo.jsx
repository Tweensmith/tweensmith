"use client";
// Kbd's sample: Northwind's keyboard shortcuts panel, for the gallery and the docs. They load this file beside the
// component, and the `demo` prop (with no keys) then draws it. An app does not need this file: nothing in the
// component asks for it, and without it `demo` changes nothing.
import { forwardRef, useState } from "react";
import { registerStyles, useStyles } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";
import { Button } from "../button/index.jsx";
import { Kbd } from "./index.jsx";

const DEMO_CSS = `
.ts-kbd-demo{box-sizing:border-box;width:100%;max-width:560px;padding:20px 20px 16px;border-radius:var(--ts-radius-lg);background:var(--ts-surface);
  box-shadow:inset 0 0 0 1px var(--ts-line);font-family:var(--ts-font);color:var(--ts-ink)}
.ts-kbd-demo__head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.ts-kbd-demo__eyebrow{margin:0 0 4px;font-size:12px;font-weight:560;color:var(--ts-ink2)}
.ts-kbd-demo__title{margin:0;font-size:17px;font-weight:640;letter-spacing:-.015em;line-height:1.25}
.ts-kbd-demo__count{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:6px;padding-top:2px;font-size:13px;color:var(--ts-ink2);font-variant-numeric:tabular-nums}
.ts-kbd-demo__count b{color:var(--ts-ink);font-weight:620}
.ts-kbd-demo__pips{display:flex;gap:3px}
.ts-kbd-demo__pip{width:14px;height:3px;border-radius:2px;background:var(--ts-line);transition:background-color .3s ease}
.ts-kbd-demo__pip.is-on{background:var(--ts-accent)}
.ts-kbd-demo__lead{margin:12px 0 4px;font-size:14px;line-height:1.5;color:var(--ts-ink2)}
.ts-kbd-demo__list{list-style:none;margin:10px 0 0;padding:0}
.ts-kbd-demo__row{display:flex;align-items:center;gap:14px;min-height:52px;padding:8px 0;box-shadow:inset 0 1px 0 var(--ts-line)}
.ts-kbd-demo__what{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
.ts-kbd-demo__action{font-size:14px;font-weight:560;line-height:1.35}
.ts-kbd-demo__hint{display:flex;align-items:center;gap:5px;font-size:13px;line-height:1.35;color:var(--ts-ink2);transition:color .25s ease}
.ts-kbd-demo__row.is-done .ts-kbd-demo__hint{color:var(--ts-accent-text)}
.ts-kbd-demo__tick{display:inline-grid;place-items:center;flex:none}
.ts-kbd-demo__keys{flex:none;font-size:14px;line-height:1.5}
.ts-kbd-demo__foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:6px;padding-top:14px;box-shadow:inset 0 1px 0 var(--ts-line)}
.ts-kbd-demo__note{margin:0;font-size:13px;line-height:1.45;color:var(--ts-ink2)}
.ts-kbd-demo__note.is-touch{display:none}
@media (pointer:coarse){.ts-kbd-demo__note.is-touch{display:block}.ts-kbd-demo__note.is-fine{display:none}}
@media (max-width:640px){
  .ts-kbd-demo{padding:16px 16px 14px}
  .ts-kbd-demo__head{flex-direction:column;gap:10px}
  .ts-kbd-demo__count{flex-direction:row-reverse;align-items:center;justify-content:flex-end;gap:10px}
  .ts-kbd-demo__foot{flex-direction:column;align-items:stretch}
}
`;
registerStyles("ts-kbd-demo", DEMO_CSS);

// ── Sample content (demo only): Northwind's keyboard shortcuts panel ─────────────────────────────────────────────
const SHORTCUTS = [
  { id: "search", action: "Search", hint: "Find a customer, an order or a page", keys: "mod+k", prevent: true },
  { id: "new", action: "New order", hint: "Start a blank order for the open customer", keys: "shift+n" },
  { id: "inbox", action: "Go to inbox", hint: "Two keys, one after the other", keys: "g i" },
  { id: "menu", action: "Command menu", hint: "Every action, by name", keys: "mod+shift+p", prevent: true },
  { id: "close", action: "Close", hint: "Dismiss the open panel", keys: "escape" },
];

const KbdDemo = forwardRef(function KbdDemo({ platform, size, tone, disabled, forceState, className, style, rest }, ref) {
  const sheetTag = useStyles("ts-kbd-demo", DEMO_CSS);
  const [found, setFound] = useState(() => new Set());
  const [round, setRound] = useState(0);
  const forced = forceState && forceState !== "default" ? forceState : undefined;
  const mark = (id) => setFound((f) => (f.has(id) ? f : new Set(f).add(id)));
  const startOver = () => { setFound(new Set()); setRound((r) => r + 1); };
  const common = { platform, size, tone, disabled, forceState: forced };
  const done = forced === "success" ? SHORTCUTS.length : found.size;
  return (
    <section ref={ref} className={"ts-kbd-demo" + (className ? " " + className : "")} style={style} aria-labelledby="ts-kbd-demo-title" {...rest}>
      {sheetTag}
      <div className="ts-kbd-demo__head">
        <div>
          <p className="ts-kbd-demo__eyebrow">Northwind · Help</p>
          <h3 className="ts-kbd-demo__title" id="ts-kbd-demo-title">Keyboard shortcuts</h3>
        </div>
        <div className="ts-kbd-demo__count" role="status">
          <span><b>{done}</b> of {SHORTCUTS.length} found</span>
          <span className="ts-kbd-demo__pips" aria-hidden="true">{SHORTCUTS.map((s, i) => <span key={s.id} className={"ts-kbd-demo__pip" + (i < done ? " is-on" : "")} />)}</span>
        </div>
      </div>
      <p className="ts-kbd-demo__lead">Every list in Northwind answers to the keyboard. Try one: press <Kbd keys="mod+k" platform={platform} tone={tone} /> anywhere on this page.</p>
      <ul className="ts-kbd-demo__list">
        {SHORTCUTS.map((s) => {
          const isDone = forced === "success" || found.has(s.id);
          return (
            <li key={s.id} className={"ts-kbd-demo__row" + (isDone ? " is-done" : "")}>
              <span className="ts-kbd-demo__what">
                <span className="ts-kbd-demo__action">{s.action}</span>
                <span className="ts-kbd-demo__hint">
                  {isDone && <span className="ts-kbd-demo__tick" aria-hidden="true"><Icon name="check" size={13} stroke={2.4} /></span>}
                  {isDone ? "You pressed it" : s.hint}
                </span>
              </span>
              <span className="ts-kbd-demo__keys">
                <Kbd key={round} keys={s.keys} listen onMatch={() => mark(s.id)} preventDefault={!!s.prevent} {...common} />
              </span>
            </li>
          );
        })}
      </ul>
      <div className="ts-kbd-demo__foot">
        <p className="ts-kbd-demo__note is-fine">Pressing a shortcut lights its keys as you hold them.</p>
        <p className="ts-kbd-demo__note is-touch">On a touch screen the keys are shown, not listened for. Attach a keyboard and they listen.</p>
        <Button variant="secondary" size="sm" onClick={startOver} disabled={found.size === 0} aria-keyshortcuts="Shift+R">
          Start over <Kbd keys="shift+r" listen={found.size > 0} onMatch={startOver} platform={platform} size="sm" />
        </Button>
      </div>
    </section>
  );
});

// the component draws this when it is asked for its sample
Kbd.sample = KbdDemo;
