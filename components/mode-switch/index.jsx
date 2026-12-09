"use client";
import { forwardRef, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { registerStyles, useStyles, useIsoLayoutEffect, useReducedMotion, usePhrases } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";

const CHOICES = ["light", "dark", "system"];
const ICONS = { light: "sun", dark: "moon", system: "desktop" };
// Every word it shows, in English; read through usePhrases, so `labels` or a Theme's Phrasebook can replace any.
// name is the control's name when `label` is not given; buttonName is the one button's name with `cycle`: the
// control's name and the current choice.
const WORDS = { name: "Colour mode", light: "Light", dark: "Dark", system: "System", buttonName: "{name}: {mode}" };
// the named springs: the thumb travels on snappy, an icon turns in on settle
const SNAPPY = { type: "spring", stiffness: 420, damping: 34 };
const SETTLE = { type: "spring", stiffness: 220, damping: 24 };
const STILL = { duration: 0 };

// What the reader's system asks for. The server cannot know, so it answers "not dark" until the page is live.
const QUERY = "(prefers-color-scheme: dark)";
const can = () => typeof matchMedia === "function";
const subscribeSystem = (f) => { if (!can()) return () => {}; const m = matchMedia(QUERY); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
const systemDark = () => can() && matchMedia(QUERY).matches;
const useSystemDark = () => useSyncExternalStore(subscribeSystem, systemDark, () => false);
const resolve = (choice, dark) => (choice === "system" ? (dark ? "dark" : "light") : choice);
const stored = (key) => { try { const v = localStorage.getItem(key); return CHOICES.includes(v) ? v : null; } catch { return null; } };
// Every switch on this page that shares a storage key, so one that changes tells the others: the browser's own
// storage event is only sent to other tabs.
const PEERS = new Map();

// Heights are Button's: 34 / 42 / 52, and 44 at least on phones and touch screens. The names without the library's
// prefix (--ms-*) are the component's own working values, not for callers.
const CSS = `
.ts-mode{--ms-h:42px;--ms-i:17px;--ms-pad:3px;--ms-hh:calc(var(--ms-h) * var(--ts-size,1));--ms-cell:calc(var(--ms-hh) - 2 * var(--ms-pad));--ms-cw:var(--ms-cell);--ms-dir:1;
  --ms-r:var(--ts-mode-switch-radius,var(--ts-radius-button,var(--ts-radius-md)));--ms-thumb:var(--ts-surface);
  position:relative;box-sizing:border-box;display:inline-flex;flex:none;vertical-align:middle;height:var(--ms-hh);margin:0;padding:var(--ms-pad);border:0;font:inherit;
  border-radius:var(--ms-r);background:var(--ts-mode-switch-fill,var(--ts-surface2));box-shadow:inset 0 0 0 1px var(--ts-mode-switch-line,var(--ts-line));
  color:var(--ts-mode-switch-ink,var(--ts-ink2));-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
@supports (color:light-dark(red,red)){.ts-mode{--ms-thumb:light-dark(var(--ts-surface),color-mix(in srgb,var(--ts-ink) 14%,var(--ts-surface2)))}}
.ts-mode:dir(rtl){--ms-dir:-1}
[dir=rtl] .ts-mode{--ms-dir:-1}
.ts-mode[data-size=sm]{--ms-h:34px;--ms-i:15px}
.ts-mode[data-size=lg]{--ms-h:52px;--ms-i:19px}
.ts-mode[data-disabled]{opacity:.5}
/* The thumb's place is a number (--ms-at, which choice) and the page's direction is read in CSS, so the first paint
   is right in a right-to-left page too, server-built or not. */
.ts-mode__thumb{position:absolute;top:var(--ms-pad);inset-inline-start:var(--ms-pad);width:var(--ms-cw);height:var(--ms-cell);pointer-events:none;
  transform:translateX(calc(var(--ms-at,0) * 100% * var(--ms-dir)));
  border-radius:max(4px,calc(var(--ms-r) - var(--ms-pad)));background:var(--ts-mode-switch-thumb-fill,var(--ms-thumb));
  box-shadow:0 1px 1.5px color-mix(in srgb,var(--ts-black) 16%,transparent),0 0 0 .5px color-mix(in srgb,var(--ts-black) 30%,transparent)}
.ts-mode__opt{all:unset;box-sizing:border-box;position:relative;display:grid;place-items:center;flex:none;width:var(--ms-cw);height:var(--ms-cell);cursor:pointer;
  border-radius:max(4px,calc(var(--ms-r) - var(--ms-pad)));color:inherit;transition:color .15s,background-color .15s;-webkit-tap-highlight-color:transparent}
/* the press area reaches the track's edge above and below, and at both ends of the row */
.ts-mode__opt::after{content:"";position:absolute;inset:calc(-1 * var(--ms-pad)) 0}
.ts-mode__opt:first-of-type::after{inset-inline-start:calc(-1 * var(--ms-pad))}
.ts-mode__opt:last-of-type::after{inset-inline-end:calc(-1 * var(--ms-pad))}
.ts-mode__opt[data-checked]{color:var(--ts-mode-switch-checked-ink,var(--ts-ink))}
.ts-mode__opt:not([data-checked]):not(:disabled):hover,.ts-mode__opt[data-force=hover]{color:var(--ts-mode-switch-checked-ink,var(--ts-ink));background:color-mix(in srgb,var(--ts-ink) 6%,transparent)}
.ts-mode__opt:focus-visible,.ts-mode__opt[data-force=focus]{outline:2px solid var(--ts-focus);outline-offset:1px}
.ts-mode__opt:disabled{cursor:not-allowed}
.ts-mode__icon{display:grid;place-items:center}
.ts-mode__icon svg{width:calc(var(--ms-i) * var(--ts-size,1));height:calc(var(--ms-i) * var(--ts-size,1))}
/* one button that steps through the choices */
.ts-mode[data-cycle]{appearance:none;-webkit-appearance:none;display:inline-grid;place-items:center;width:var(--ms-hh);min-width:0;min-height:0;padding:0;line-height:1;text-transform:none;letter-spacing:normal;cursor:pointer;color:var(--ts-mode-switch-checked-ink,var(--ts-ink));transition:background-color .15s}
.ts-mode[data-cycle]:not(:disabled):hover,.ts-mode[data-cycle][data-force=hover]{background:color-mix(in srgb,var(--ts-mode-switch-fill,var(--ts-surface2)) 90%,var(--ts-ink))}
.ts-mode[data-cycle]:focus-visible,.ts-mode[data-cycle][data-force=focus]{outline:2px solid var(--ts-focus);outline-offset:2px}
.ts-mode[data-cycle]:disabled{cursor:not-allowed}
.ts-mode__stack{display:grid;place-items:center}
.ts-mode__stack>*{grid-area:1/1}
.ts-mode__say{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
/* a phone or a touch screen: 44px tall at least, and each choice 44px wide */
@media (max-width:640px),(pointer:coarse){.ts-mode,.ts-mode[data-size=sm]{--ms-h:44px}.ts-mode{--ms-cw:max(var(--ms-cell),44px)}}
/* forced colours remove fills and shadows: the track keeps an edge and the chosen one is the system's highlight */
@media (forced-colors:active){
  .ts-mode{outline:1px solid ButtonBorder;outline-offset:-1px}
  .ts-mode__thumb{forced-color-adjust:none;background:Highlight;box-shadow:none}
  .ts-mode__opt[data-checked]{forced-color-adjust:none;color:HighlightText}
}
.ts-mode-demo{display:flex;flex-direction:column;align-items:center;gap:18px}
/* a drawing of a page in the chosen mode, made from the theme's two fixed ends so it reads in any preset */
.ts-mode-demo__page{--pg:var(--ts-white);--pi:var(--ts-black);box-sizing:border-box;display:flex;flex-direction:column;gap:9px;width:196px;height:120px;padding:14px;border-radius:var(--ts-radius-lg);
  background:color-mix(in srgb,var(--pg) 95%,var(--pi));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--pi) 14%,transparent);transition:background-color .3s,box-shadow .3s}
.ts-mode-demo__page[data-mode=dark]{--pg:var(--ts-black);--pi:var(--ts-white);background:color-mix(in srgb,var(--pg) 90%,var(--pi))}
.ts-mode-demo__page>span{height:7px;border-radius:99px;background:color-mix(in srgb,var(--pi) 22%,transparent);transition:background-color .3s}
.ts-mode-demo__page>span:first-child{width:46%;height:11px;margin-bottom:5px;background:color-mix(in srgb,var(--pi) 82%,transparent)}
.ts-mode-demo__page>span:last-child{width:62%}
`;
registerStyles("ts-mode-switch", CSS);

const on = (v) => (v ? "" : undefined);
// How an icon turns in when it is chosen. Every icon is upright at rest: the sun's eighth of a turn lands on its
// own rays; the moon and the screen only grow.
const turn = (c, chosen) => (c === "light" && !chosen ? -45 : 0);

/**
 * Mode Switch — the reader's choice of light, dark or whatever their system uses, as icons.
 * It draws a sun, a moon and a screen and never a word; each has a name for a screen reader and a tooltip.
 * Signature: the thumb travels to the chosen icon on the snappy spring and the icon turns in to meet it.
 * `value` is the choice ("light", "dark" or "system"); `onModeChange` is given what that comes to ("light" or
 * "dark"), once when the page is live and again whenever it changes, including when the system flips while the
 * choice is "system". Hand that to `<Theme mode>`. With `storageKey` it remembers the choice in the browser and
 * keeps other tabs in step.
 * `system={false}` leaves the two modes; `cycle` makes it one button that steps to the next choice.
 * A radio group: one tab stop, arrows choose. The ref goes to the group (the button, with `cycle`).
 */
export const ModeSwitch = forwardRef(function ModeSwitch({
  value,
  defaultValue = "system",
  onChange,
  onModeChange,
  storageKey,
  system = true,
  cycle = false,
  size = "md",
  disabled = false,
  label,
  labels,
  demo = false,
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-mode-switch", CSS);
  const reduce = useReducedMotion();
  const dark = useSystemDark();
  const controlled = value !== undefined;
  const [inner, setInner] = useState(CHOICES.includes(defaultValue) ? defaultValue : "system");
  const choice = controlled ? (CHOICES.includes(value) ? value : "system") : inner;
  const choices = system ? CHOICES : CHOICES.slice(0, 2);
  // with no system choice on offer, "system" is shown as the mode it comes to
  const shown = choices.includes(choice) ? choice : resolve(choice, dark);
  const idx = choices.indexOf(shown);
  const isDisabled = disabled || forceState === "disabled";
  const say = usePhrases("mode-switch", WORDS, labels);
  const sized = size === "sm" || size === "lg" ? size : undefined;   // md is the default: no attribute

  const root = useRef(null);
  const setRoot = (el) => { root.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; };
  // nothing travels until the page has settled on its first choice (a stored one is taken before the first paint)
  // (a frame later, not in an effect: React runs effects before the re-render a stored choice asks for)
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  const [said, setSaid] = useState("");

  const live = useRef({});
  live.current = { choice, controlled, onChange, onModeChange, storageKey };
  const now = useRef(choice);   // the choice as of this commit, moved on at once when storage hands over another
  now.current = choice;
  const take = (next, e) => {
    const l = live.current;
    if (next === (l.controlled ? l.choice : now.current)) return;
    now.current = next;
    if (!l.controlled) setInner(next);
    l.onChange?.(next, e);
  };
  // The stored choice is read once the page is live (a server cannot see it), and again when another tab writes it.
  // Both this and the telling below run before the browser paints, so a page built in the browser never shows a
  // frame of the wrong mode.
  const reader = useRef(null);
  useIsoLayoutEffect(() => {
    if (!storageKey) return;
    const read = () => { const v = stored(storageKey); if (v) take(v, null); };
    reader.current = read;
    read();
    if (!PEERS.has(storageKey)) PEERS.set(storageKey, new Set());
    PEERS.get(storageKey).add(read);
    const h = (e) => { if (e.key === storageKey || e.key === null) read(); };
    addEventListener("storage", h);
    return () => { removeEventListener("storage", h); PEERS.get(storageKey)?.delete(read); };
  }, [storageKey]);
  // A press is written once the choice has really changed (a controlling parent may not take it), and the other
  // switches on this page with the same key are told.
  const pending = useRef(null);
  useIsoLayoutEffect(() => {
    const key = live.current.storageKey;
    if (!key || pending.current !== choice) return;
    pending.current = null;
    try { localStorage.setItem(key, choice); } catch { /* private mode: the choice lasts for this visit */ }
    for (const read of PEERS.get(key) ?? []) if (read !== reader.current) read();
  }, [choice]);
  // What the choice comes to, told once on the live page and then on every change. It is read here, not in the
  // render, so a page built on a server is never told the server's guess first.
  const told = useRef(null);
  useIsoLayoutEffect(() => {
    // a controlled switch is whatever its parent says, even when the parent has not taken a stored choice
    const mode = resolve(live.current.controlled ? choice : now.current, systemDark());
    if (told.current !== mode) { told.current = mode; live.current.onModeChange?.(mode); }
  }, [choice, dark]);

  const name = rest["aria-label"] ?? label ?? say("name");
  const pick = (next, e) => {
    if (isDisabled || next === shown) return;
    pending.current = next;
    if (cycle) setSaid(say("buttonName", { name, mode: say(next) }));
    take(next, e);
  };
  // a choice that changed from outside while focus was inside: focus follows the chosen one
  useEffect(() => {
    const el = root.current, a = typeof document !== "undefined" ? document.activeElement : null;
    if (!el || !a || a === el || !el.contains(a) || a.getAttribute("aria-checked") === "true") return;
    el.querySelector("[aria-checked=true]")?.focus();
  }, [idx]);

  const onKeyDown = (e) => {
    rest.onKeyDown?.(e);
    if (e.defaultPrevented || isDisabled) return;
    const k = e.key;
    let to = -1;
    if (k === "Home") to = 0;
    else if (k === "End") to = choices.length - 1;
    else if (k === "ArrowDown" || k === "ArrowUp" || k === "ArrowRight" || k === "ArrowLeft") {
      let d = k === "ArrowDown" || k === "ArrowRight" ? 1 : -1;
      if ((k === "ArrowRight" || k === "ArrowLeft") && getComputedStyle(e.currentTarget).direction === "rtl") d = -d;
      to = (idx + d + choices.length) % choices.length;
    }
    if (to < 0) return;
    e.preventDefault();
    pick(choices[to], e);
    root.current?.querySelectorAll("[role=radio]")[to]?.focus();
  };

  let control;
  if (cycle) {
    const next = choices[(idx + 1) % choices.length];
    control = (
      <><button {...rest} ref={setRoot} type="button" className={"ts-mode" + (className ? " " + className : "")} data-cycle="" data-size={sized} data-value={shown}
        data-disabled={on(isDisabled)} data-force={forceState === "hover" || forceState === "focus" ? forceState : undefined}
        aria-label={say("buttonName", { name, mode: say(shown) })} title={rest.title ?? say(shown)} disabled={isDisabled} style={style}
        onClick={(e) => { rest.onClick?.(e); if (!e.defaultPrevented) pick(next, e); }}>
        <span className="ts-mode__stack" aria-hidden>
          {choices.map((c, i) => (
            <motion.span key={c} className="ts-mode__icon" initial={false}
              animate={{ opacity: i === idx ? 1 : 0, scale: i === idx ? 1 : 0.5, rotate: i === idx ? 0 : i < idx ? -90 : 90 }}
              transition={reduce || !ready ? STILL : SETTLE}>
              <Icon name={ICONS[c]} />
            </motion.span>
          ))}
        </span>
      </button><span className="ts-mode__say" role="status">{said}</span></>
    );
  } else {
    const hoverAt = forceState === "hover" ? choices.findIndex((_, i) => i !== idx) : -1;
    control = (
      <div {...rest} ref={setRoot} role="radiogroup" aria-label={name} aria-disabled={isDisabled || undefined} className={"ts-mode" + (className ? " " + className : "")}
        data-size={sized} data-value={shown} data-disabled={on(isDisabled)} style={style} onKeyDown={onKeyDown}>
        <motion.span className="ts-mode__thumb" aria-hidden initial={false} animate={{ "--ms-at": idx }} transition={reduce || !ready ? STILL : SNAPPY} />
        {choices.map((c, i) => (
          <button key={c} type="button" role="radio" aria-checked={i === idx} aria-label={say(c)} title={say(c)} tabIndex={i === idx ? 0 : -1} disabled={isDisabled}
            className="ts-mode__opt" data-checked={on(i === idx)} data-force={i === hoverAt ? "hover" : forceState === "focus" && i === idx ? "focus" : undefined}
            onClick={(e) => pick(c, e)}>
            <motion.span className="ts-mode__icon" initial={false} animate={{ scale: i === idx ? 1 : 0.88, rotate: turn(c, i === idx) }} transition={reduce || !ready ? STILL : SETTLE}>
              <Icon name={ICONS[c]} />
            </motion.span>
          </button>
        ))}
      </div>
    );
  }

  if (!demo) return <>{sheetTag}{control}</>;
  // Sample content (demo only): a drawing of a page that follows the choice.
  return (
    <>{sheetTag}<div className="ts-mode-demo">
      <div className="ts-mode-demo__page" data-mode={resolve(shown, dark)} aria-hidden><span /><span /><span /><span /></div>
      {control}
    </div></>
  );
});
