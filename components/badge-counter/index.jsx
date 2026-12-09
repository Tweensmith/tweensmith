"use client";
import { forwardRef, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "motion/react";
import { flag, registerStyles, useStyles, usePhrases, useReducedMotion } from "../_shared/theme.jsx";
import { Icon } from "../_shared/icons.jsx";
import { RollingNumber } from "../_shared/rolling-number.jsx";

// Where the bubble sits. The four physical placements stay where they say in either direction; the four logical
// ones follow the text: "top-end" is the top right in left to right and the top left in right to left. Each group
// below is the placements that land on one corner; [data-at] keeps each rule as strong as it was.
const AT = {
  tl: '[data-at]:where([data-at=top-left],[data-at=top-start]:dir(ltr),[data-at=top-end]:dir(rtl))',
  br: '[data-at]:where([data-at=bottom-right],[data-at=bottom-end]:dir(ltr),[data-at=bottom-start]:dir(rtl))',
  bl: '[data-at]:where([data-at=bottom-left],[data-at=bottom-start]:dir(ltr),[data-at=bottom-end]:dir(rtl))',
};
const CSS = `
.ts-badge-demo{display:flex;flex-direction:column;align-items:center;gap:26px;font-family:var(--ts-font)}
.ts-badge-row{display:flex;align-items:center;gap:22px}
.ts-badge-host{all:unset;box-sizing:border-box;position:relative;display:grid;place-items:center;width:var(--bd-host);height:var(--bd-host);border-radius:var(--ts-radius-md);cursor:pointer;
  color:var(--ts-ink);background:var(--ts-surface);box-shadow:inset 0 0 0 1px var(--ts-line);transition:background-color .15s}
.ts-badge-host:hover{background:var(--ts-surface2)}
.ts-badge-host:focus-visible{outline:2px solid var(--ts-focus);outline-offset:2px}
.ts-badge-host.is-round{border-radius:99px}
.ts-badge{box-sizing:border-box;position:absolute;top:0;right:0;translate:38% -38%;display:inline-flex;align-items:center;justify-content:center;min-width:var(--bd-h);height:var(--bd-h);padding:0 calc(var(--bd-h) * .3);
  border-radius:99px;font-size:calc(var(--bd-h) * .6);font-weight:700;line-height:1;background:var(--tone);color:var(--tone-ink);
  box-shadow:0 0 0 2.5px var(--ts-bg);pointer-events:none;white-space:nowrap}
.ts-badge.is-dot{min-width:0;width:calc(var(--bd-h) * .55);height:calc(var(--bd-h) * .55);padding:0;translate:15% -15%}
.ts-badge__ring{position:absolute;inset:0;border-radius:inherit;box-shadow:0 0 0 2px var(--tone)}
.ts-badge__plus{font-size:.85em;margin-inline-start:1px}
.ts-badge-ctl{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.ts-badge-ctl button{all:unset;box-sizing:border-box;height:30px;padding:0 11px;border-radius:99px;font-size:12px;font-weight:550;font-family:var(--ts-font-mono);cursor:pointer;color:var(--ts-ink);background:var(--ts-surface2);box-shadow:inset 0 0 0 1px var(--ts-line)}
.ts-badge-ctl button:hover{background:color-mix(in srgb,var(--ts-surface2) 80%,var(--ts-ink))}
.ts-badge-ctl button:focus-visible{outline:2px solid var(--ts-focus);outline-offset:2px}
.ts-badge-wrap{position:relative;display:inline-flex;vertical-align:middle;flex:none}
.ts-badge-wrap:not(.has-host){display:inline-grid;place-items:center}
.ts-badge-wrap.is-on:not(.has-host){min-width:var(--bd-h,20px);height:var(--bd-h,20px)}
.ts-badge-wrap:not(.has-host) .ts-badge{position:relative;top:auto;right:auto;translate:none}
.ts-badge${AT.tl}{right:auto;left:0;translate:-38% -38%}
.ts-badge${AT.br}{top:auto;bottom:0;translate:38% 38%}
.ts-badge${AT.bl}{top:auto;right:auto;bottom:0;left:0;translate:-38% 38%}
.ts-badge[data-overlap=circle]{translate:5% -5%}
.ts-badge[data-overlap=circle]${AT.tl}{translate:-5% -5%}
.ts-badge[data-overlap=circle]${AT.br}{translate:5% 5%}
.ts-badge[data-overlap=circle]${AT.bl}{translate:-5% 5%}
.ts-badge.is-dot[data-overlap=rect]{translate:15% -15%}
.ts-badge.is-dot[data-overlap=rect]${AT.tl}{translate:-15% -15%}
.ts-badge.is-dot[data-overlap=rect]${AT.br}{translate:15% 15%}
.ts-badge.is-dot[data-overlap=rect]${AT.bl}{translate:-15% 15%}
.ts-badge.is-dot[data-overlap=circle]{translate:-10% 10%}
.ts-badge.is-dot[data-overlap=circle]:where(:dir(rtl)):where([data-at$="-end"],[data-at$="-start"]){translate:10% 10%}
.ts-avatar{display:grid;place-items:center;width:100%;height:100%;border-radius:inherit;font-size:calc(var(--bd-host) * .34);font-weight:650;background:color-mix(in srgb,var(--ts-accent) 22%,var(--ts-surface2))}
@media (max-width:640px),(pointer:coarse){
  .ts-badge-ctl{gap:8px;max-width:340px}
  .ts-badge-ctl button{height:44px;min-width:44px;padding:0 14px;font-size:13px;text-align:center}
}
`;
registerStyles("ts-badge-counter", CSS);

// badge height in px: sm sits on a 28-32px avatar or tab, md on a 40-48px icon button, lg on a large tile or app icon
const SIZES = { sm: 16, md: 20, lg: 24 };
const sizePx = (size) => (typeof size === "number" ? size : SIZES[size] ?? SIZES.md);

const TONES = { danger: ["var(--ts-danger)", "var(--ts-bg)"], accent: ["var(--ts-accent)", "var(--ts-accent-ink)"], ink: ["var(--ts-ink)", "var(--ts-bg)"], success: ["var(--ts-success)", "var(--ts-bg)"] };

// True on a server and in the render that hydrates a server's HTML, false in a page drawn by the client alone.
const never = () => () => {};
const no = () => false;
const yes = () => true;

/** Badge — the count bubble on its own, for placing on any relatively positioned element. */
export function Badge({ count = 0, max = 99, kind = "count", tone = "danger", size = "md", pulse = true, showZero = false, placement = "top-end", overlap = "rect" }) {
  const sheetTag = useStyles("ts-badge-counter", CSS);
  const px = sizePx(size);
  const reduce = useReducedMotion();
  // drawn by a server (or hydrating its HTML): a badge already showing is written at rest, so it reads before any
  // script runs; one that appears later, and a count that changes, still move. Held from the first render.
  const atRest = useRef(useSyncExternalStore(never, no, yes)).current;
  const prev = useRef(count);
  const [ping, setPing] = useState(0);
  useEffect(() => {
    if (count > prev.current) setPing((p) => p + 1); // only increases ask for attention
    prev.current = count;
  }, [count]);
  const over = count > max;
  const visible = count > 0 || showZero;
  const [bg, ink] = TONES[tone] ?? TONES.danger;
  return (
    <>{sheetTag}<AnimatePresence initial={!atRest}>
      {visible && (
        <motion.span
          key="b"
          className={"ts-badge" + (kind === "dot" ? " is-dot" : "")}
          data-at={placement}
          data-overlap={overlap}
          style={{ "--tone": bg, "--tone-ink": ink, "--bd-h": px + "px" }}
          initial={reduce ? { opacity: 0 } : { scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { scale: 0, opacity: 0, transition: { duration: 0.15 } }}
          transition={{ type: "spring", stiffness: 600, damping: 22 }}
          layout={!reduce}
          aria-hidden
        >
          {kind !== "dot" && (
            <AnimatePresence mode="popLayout" initial={false}>
              {over ? (
                <motion.span key="over" initial={reduce ? { opacity: 0 } : { y: "-110%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "110%", opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26 }} style={{ display: "inline-flex", alignItems: "baseline" }}>
                  {max}<span className="ts-badge__plus">+</span>
                </motion.span>
              ) : (
                <motion.span key="n" initial={reduce ? { opacity: 0 } : { y: "-110%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "110%", opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26 }} style={{ display: "inline-flex" }}>
                  <RollingNumber value={Math.max(0, count)} stiffness={420} damping={30} />
                </motion.span>
              )}
            </AnimatePresence>
          )}
          {pulse && !reduce && ping > 0 && (
            <motion.span key={ping} className="ts-badge__ring" initial={{ scale: 1, opacity: 0.8 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 0.7, ease: "easeOut" }} />
          )}
        </motion.span>
      )}
    </AnimatePresence></>
  );
}

// The words Badge Counter writes itself, for screen readers: what the count says, and that with its label.
const WORDS = { moreThan: "more than {max}", dotNew: "new", dotNothing: "nothing new", named: "{label}: {words}" };

/**
 * BadgeCounter — a count (or a dot) on the caller's own element: wrap an icon button, an avatar, a tab.
 * Signature: digits roll like an odometer as the count changes, and past the cap (99) the number
 * rolls over into "99+" instead of growing; only increases send out a ring, decreases stay quiet.
 * Changes are announced politely ("Notifications: 3"). `demo` shows the gallery's three sample hosts.
 */
export const BadgeCounter = forwardRef(function BadgeCounter({
  count = 0,
  max = 99,
  kind = "count",
  tone = "danger",
  size = "md",
  hostSize = 48,
  pulse = true,
  showZero = false,
  placement = "top-end",
  overlap = "rect",
  label = "",
  labels,
  announce = true,
  children,
  simulate = false,
  showControls = true,
  demo = false,
  forceState,
  className,
  style,
  ...rest
}, ref) {
  const sheetTag = useStyles("ts-badge-counter", CSS);
  const say = usePhrases("badge-counter", WORDS, labels);
  const [own, setOwn] = useState(count);
  useEffect(() => { setOwn(count); }, [count]);
  useEffect(() => {
    if (!simulate) return;
    const t = setInterval(() => setOwn((c) => (c > max + 4 ? 0 : c + 1 + Math.floor(Math.random() * 3))), 900);
    return () => clearInterval(t);
  }, [simulate, max]);
  // the shown count follows the caller's `count`; only simulate (and the demo's buttons) move it on their own
  const n = Math.max(0, Math.floor(forceState === "empty" ? 0 : simulate || demo ? own : Number(count) || 0));

  // polite announcement of changes only (never on mount): "Notifications: 3"
  const [said, setSaid] = useState("");
  const first = useRef(true);
  const visible = n > 0 || showZero;
  const words = kind === "dot" ? (n > 0 ? say("dotNew") : say("dotNothing")) : n > max ? say("moreThan", { max }) : String(n);
  // the demo's bubble sits on its Notifications button, so its changes are announced under that name
  const named = label || (demo ? "Notifications" : "");
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!announce) return;
    const t = setTimeout(() => setSaid(named ? say("named", { label: named, words }) : words), 250);
    return () => clearTimeout(t);
  }, [words]);

  const liveRegion = announce ? <span className="ts-sr" role="status" aria-live="polite" aria-atomic="true">{said}</span> : null;
  if (demo) return <>{sheetTag}<BadgeDemo ref={ref} live={liveRegion} count={forceState === "empty" ? 0 : own} setCount={setOwn} max={max} kind={kind} tone={tone} size={size} hostSize={hostSize} pulse={pulse} showZero={showZero} placement={placement} overlap={overlap} showControls={showControls} className={className} style={style} rest={rest} /></>;

  const hasHost = children != null && children !== false;
  return (
    <>{sheetTag}<span ref={ref} className={"ts-badge-wrap" + (hasHost ? " has-host" : "") + (visible ? " is-on" : "") + (className ? " " + className : "")} style={{ "--bd-h": sizePx(size) + "px", ...style }} {...rest} data-empty={flag(n === 0)}>
      {children}
      <Badge count={n} max={max} kind={kind} tone={tone} size={size} pulse={pulse} showZero={showZero} placement={placement} overlap={overlap} />
      {liveRegion}
      {!hasHost && visible && <span className="ts-sr">{label ? say("named", { label, words }) : words}</span>}
    </span></>
  );
});

const BadgeDemo = forwardRef(function BadgeDemo({ live, count, setCount, max, kind, tone, size, hostSize, pulse, showZero, placement, overlap, showControls, className, style, rest }, ref) {
  const label = (n) => (n > max ? `more than ${max}` : String(n));
  const host = (icon, name, round, n, child) => (
    <button type="button" className={"ts-badge-host" + (round ? " is-round" : "")} aria-label={n > 0 ? `${name}, ${label(n)} unread` : name} onClick={() => setCount(0)}>
      {child ?? <Icon name={icon} size={Math.round(hostSize * 0.44)} />}
      <Badge count={n} max={max} kind={kind} tone={tone} size={size} pulse={pulse} showZero={showZero} placement={placement} overlap={overlap} />
    </button>
  );
  return (
    <div ref={ref} className={"ts-badge-demo" + (className ? " " + className : "")} style={{ "--bd-host": hostSize + "px", ...style }} {...rest}>
      <div className="ts-badge-row">
        {host("bell", "Notifications", false, count)}
        {host("message", "Messages", false, Math.max(0, Math.round(count / 3)))}
        {host(null, "Maya Chen", true, count > 0 ? 1 : 0, <span className="ts-avatar">MC</span>)}
      </div>
      {showControls && (
        <div className="ts-badge-ctl">
          <button type="button" onClick={() => setCount((c) => Math.max(0, c - 1))}>−1</button>
          <button type="button" onClick={() => setCount((c) => c + 1)}>+1</button>
          <button type="button" onClick={() => setCount((c) => c + 25)}>+25</button>
          <button type="button" onClick={() => setCount(max - 1)}>{max - 1}</button>
          <button type="button" onClick={() => setCount(0)}>Clear</button>
        </div>
      )}
      {live}
    </div>
  );
});
