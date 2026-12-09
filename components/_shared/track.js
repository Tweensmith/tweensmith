// track.js — one drag, snap and inertia track over plain DOM. No React, no dependency, nothing about how a slide looks.
//
// A track is one axis of movement in pixels. You hand it the places it may come to rest (`points`); it hands you a
// position on every frame (`onFrame`) and, the moment a release, a key or a call decides where it will land, the
// landing (`onTarget`). It knows where it will rest from the instant it is let go: the release speed is projected
// forward, a resting point is picked, and ONE spring runs there starting at the hand's own speed.
//
//   import { createTrack, bindDrag, bindWheel, SPRINGS } from "../_shared/track.js";
//
//   const track = createTrack({
//     points: [0, 420, 840],     // px, ascending: where it may rest. [] = no resting points: it coasts and stops.
//     period: 0,                 // > 0: the track goes round; a position and position + period are the same place.
//     bounds: [0, 840],          // without a period: past these it follows less and less (rubber band), springs back.
//     spring: "settle",          // a name in SPRINGS (the kit's tokens) or [stiffness, damping]
//     maxFlick: 3,               // a release lands at most this many points from where the drag began
//     glide: 0.2,                // s: how far a release coasts in the projection (landing = position + speed * glide)
//     flick: 300,                // px/s: at or above it a release always lands ahead of the motion, never behind it
//     band: 120,                 // px: the most it can be pulled past a bound
//     maxSpeed: 6000,            // px/s: the release speed is capped here
//     onFrame(position, velocity) {},          // every frame while it moves, and on every drag move
//     onTarget(index, position, reason) {},    // the landing is decided (index into points; with a period, wrapped)
//     onRest(position, index) {},              // it has come to rest
//     onMotion(moving) {},                     // true when it starts moving or is held, false at rest (will-change)
//   });
//   track.grab();                 // a hand takes it: stops where it is (catches a moving track), held
//   track.drag(delta);            // while held: the position is where it was grabbed plus delta (px), exactly
//   track.release(velocity, reason, { instant });   // let go at velocity px/s: the landing is decided now (instant:
//                                 // put it there at once, for reduced motion)
//   track.to(index, { reason, instant, velocity, nearest });   // spring (or jump) to a point; with a period, the
//                                 // nearest turn of that point unless nearest is false (then index is unbounded)
//   track.step(delta, { reason, instant });  // delta points from the current landing (wraps with a period)
//   track.set({ points, period, bounds, ... });   // new geometry (a resize): keeps the landing, maps the position
//   track.jump(position);         // put it there, at rest, no motion
//   track.position, track.velocity, track.index (landing, wrapped), track.unbounded (landing, not wrapped),
//   track.landing (px), track.held, track.moving
//   track.destroy();
//
//   bindDrag(element, { axis, slop, ignore, enabled, onPress, onStart, onMove, onEnd })  -> unbind()
//     A pointer gesture: a press that travels under `slop` px is a press (a link or button under it works); past it,
//     the first move decides the direction: with axis "x" a mostly vertical move is left to the page and never
//     captured (pair it with touch-action: pan-y), axis "y" the reverse, axis "both" takes any direction.
//     onPress(e) -> true when the press caught something in motion (the click that follows is swallowed).
//     onStart(e), onMove({ dx, dy, e }) with the full offset from the press, onEnd({ vx, vy, moved, cancelled }).
//     The release speed is measured over the last 80ms of the pointer and is 0 if it stood still before letting go.
//     After a drag that moved, the click that follows is swallowed; native dragging of pictures, links and text
//     never starts. Presses that start on `ignore` (a selector) are left alone.
//   bindWheel(element, { enabled, canTake(dx), onStart, onMove(total), onEnd(velocity, total) }) -> unbind()
//     A trackpad's sideways swipe, or a wheel with Shift, as a gesture: followed while it pushes, ended (and the
//     landing decided) as soon as its push fades, the fading momentum swallowed. A vertical wheel is never taken.
//
// How the five pieces after Carousel use it (the engine knows nothing of any of them):
//   slides angled in depth: points at each slide's centre; onFrame turns each slide by its distance from the centre.
//   a ring: period = one turn (n * spacing); onFrame maps position to an angle (position / spacing * 360 / n).
//   a deck of cards: points [0, d, 2d ...] with bounds; onFrame maps position / d to which card is up and how far.
//   a canvas dragged without end: two tracks (x and y), points [] (free coast, rest where the projection said),
//     one bindDrag with axis "both" feeding dx to one and dy to the other.
//   anything that snaps a value by hand (a picker wheel, a stepper): points at each value, bindDrag axis "y".
//
// One requestAnimationFrame loop serves every track on the page while any of them moves; none runs at rest.

export const SPRINGS = { snappy: [420, 34], settle: [220, 24], soft: [120, 18], entrance: [90, 16], playful: [90, 9] };

const STEP = 1 / 240;            // s, the integration step
const REST_X = 0.25, REST_V = 6; // px, px/s: under both it is at rest
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const moving = new Set();
let raf = 0, last = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  for (const t of [...moving]) t(dt);
  raf = moving.size ? requestAnimationFrame(frame) : 0;
}
function run(tick) {
  moving.add(tick);
  if (!raf && typeof requestAnimationFrame !== "undefined") { last = performance.now(); raf = requestAnimationFrame(frame); }
}
function halt(tick) {
  moving.delete(tick);
  if (!moving.size && raf && typeof cancelAnimationFrame !== "undefined") { cancelAnimationFrame(raf); raf = 0; }
}

export function createTrack(options = {}) {
  const o = {
    points: [], period: 0, bounds: null, spring: "settle", maxFlick: Infinity, glide: 0.2, flick: 300, band: 120, maxSpeed: 6000,
    onFrame: null, onTarget: null, onRest: null, onMotion: null,
  };
  const t = {
    position: 0, velocity: 0, held: false, moving: false,
    unbounded: 0,          // the landing's point index, not wrapped (with a period it counts turns)
    landing: 0,            // the landing in px; null while coasting with no points
    mode: "rest",          // rest | held | spring | coast
  };
  let grabbedAt = 0, from = 0, alive = true;

  const n = () => o.points.length;
  const looped = () => o.period > 0 && n() > 0;
  const springOf = () => (Array.isArray(o.spring) ? o.spring : SPRINGS[o.spring] ?? SPRINGS.settle);
  const pointAt = (i) => {
    const c = n();
    if (!c) return 0;
    if (!looped()) return o.points[clamp(i, 0, c - 1)];
    return o.points[mod(i, c)] + Math.floor(i / c) * o.period;
  };
  const wrap = (i) => (looped() ? mod(i, n()) : clamp(i, 0, Math.max(0, n() - 1)));
  // the point nearest a position, as an unbounded index
  const nearest = (x) => {
    const c = n();
    if (!c) return 0;
    let lo = 0, hi = c - 1;
    if (looped()) { const k = Math.floor((x - o.points[0]) / o.period) * c; lo = k - 1; hi = k + c + 1; }
    let best = lo, d = Infinity;
    for (let i = lo; i <= hi; i++) { const e = Math.abs(pointAt(i) - x); if (e < d) { d = e; best = i; } }
    return best;
  };
  // the first point strictly ahead of x in direction s
  const ahead = (x, s) => {
    let i = nearest(x);
    if (s > 0) { while ((looped() || i < n() - 1) && pointAt(i) <= x + 0.5) i++; }
    else { while ((looped() || i > 0) && pointAt(i) >= x - 0.5) i--; }
    return i;
  };
  // past a bound the position follows less and less, never further than `band` beyond it
  const lim = () => (looped() || !o.bounds ? null : o.bounds);
  const banded = (x) => {
    const b = lim(), L = o.band;
    if (!b) return x;
    if (x < b[0]) return L > 0 ? b[0] - L * (1 - Math.exp(-(b[0] - x) / L)) : b[0];
    if (x > b[1]) return L > 0 ? b[1] + L * (1 - Math.exp(-(x - b[1]) / L)) : b[1];
    return x;
  };
  const unbanded = (x) => {
    const b = lim(), L = o.band;
    if (!b || L <= 0) return x;
    if (x < b[0]) return b[0] + L * Math.log(1 - Math.min(0.97, (b[0] - x) / L));
    if (x > b[1]) return b[1] - L * Math.log(1 - Math.min(0.97, (x - b[1]) / L));
    return x;
  };

  const paint = () => o.onFrame?.(t.position, t.velocity);
  const motion = (on) => {
    if (t.moving === on) return;
    t.moving = on;
    o.onMotion?.(on);
  };
  const rest = () => {
    halt(tick);
    t.mode = "rest";
    t.held = false;
    t.velocity = 0;
    if (t.landing !== null) t.position = t.landing;
    paint();
    motion(false);
    o.onRest?.(t.position, wrap(t.unbounded));
  };
  function tick(dt) {
    if (!alive) { halt(tick); return; }
    if (t.mode === "spring") {
      const [k, c] = springOf();
      let x = t.position, v = t.velocity;
      const goal = t.landing;
      for (let s = dt; s > 1e-9; s -= STEP) {
        const h = Math.min(STEP, s);
        v += (-k * (x - goal) - c * v) * h;
        x += v * h;
      }
      t.position = x; t.velocity = v;
      if (Math.abs(x - goal) < REST_X && Math.abs(v) < REST_V) { rest(); return; }
    } else if (t.mode === "coast") {
      const f = Math.exp(-dt / Math.max(0.01, o.glide));
      // exact integral of v(t) = v0 e^(-t/glide): lands precisely where the projection said
      t.position += t.velocity * o.glide * (1 - f);
      t.velocity *= f;
      if (Math.abs(t.velocity) < REST_V) { t.landing = t.position; rest(); return; }
    } else { halt(tick); return; }
    paint();
  }
  const decide = (target, reason, velocity) => {
    t.unbounded = target;
    t.landing = pointAt(target);
    t.velocity = velocity;
    o.onTarget?.(wrap(target), t.landing, reason);
  };
  const go = (instant) => {
    if (instant || !n()) {
      if (!n()) t.landing = t.position;
      rest();
      return;
    }
    t.mode = "spring";
    t.held = false;
    motion(true);
    run(tick);
  };

  const api = {
    get position() { return t.position; },
    get velocity() { return t.velocity; },
    get held() { return t.held; },
    get moving() { return t.moving; },
    get index() { return wrap(t.unbounded); },
    get unbounded() { return t.unbounded; },
    get landing() { return t.landing; },
    pointAt, nearest,
    set(next = {}) {
      // keep the landing; map the position by its place between neighbouring points
      const before = { points: o.points, period: o.period }, x = t.position, i0 = t.unbounded;
      const frac = (() => {
        if (!before.points.length) return null;
        const a = pointAt(i0);
        const j = x >= a ? i0 + 1 : i0 - 1, b = pointAt(j);
        return b === a ? 0 : ((x - a) / (b - a)) * (j - i0);
      })();
      Object.assign(o, next);
      if (!n()) return api;
      const i = looped() ? i0 : clamp(i0, 0, n() - 1);
      t.unbounded = i;
      t.landing = pointAt(i);
      if (frac !== null && t.mode !== "coast") {
        const a = pointAt(i), j = frac >= 0 ? i + 1 : i - 1, b = pointAt(j);
        t.position = a + Math.abs(frac) * (b - a);
        if (!Number.isFinite(t.position)) t.position = a;
      }
      if (t.mode === "held") grabbedAt = unbanded(t.position) - (t.lastDelta ?? 0);
      if (t.mode === "rest") t.position = t.landing;
      paint();
      return api;
    },
    grab() {
      if (!alive) return;
      halt(tick);
      from = t.mode === "spring" ? t.unbounded : nearest(t.position);
      t.mode = "held";
      t.held = true;
      t.velocity = 0;
      t.lastDelta = 0;
      grabbedAt = unbanded(t.position);
      motion(true);
    },
    drag(delta) {
      if (t.mode !== "held") return;
      t.lastDelta = delta;
      t.position = banded(grabbedAt + delta);
      paint();
    },
    release(velocity = 0, reason = "drag", { instant = false } = {}) {
      if (t.mode !== "held") return;
      let v = Number(velocity) || 0;
      if (Math.abs(v) > o.maxSpeed) v = Math.sign(v) * o.maxSpeed;
      t.held = false;
      const x = t.position;
      if (!n()) {
        // no resting points: coast, and stop exactly where the projection says
        t.landing = x + v * o.glide;
        t.velocity = v;
        o.onTarget?.(-1, t.landing, reason);
        t.mode = "coast";
        motion(true);
        run(tick);
        return;
      }
      const b = lim();
      let i;
      if (b && x < b[0] - 0.5) i = 0;
      else if (b && x > b[1] + 0.5) i = n() - 1;
      else {
        i = nearest(x + v * o.glide);
        // fast enough to mean it: the landing is ahead of the motion, so the spring never turns back at the start
        if (Math.abs(v) >= o.flick && (pointAt(i) - x) * v <= 0) i = ahead(x, Math.sign(v));
        if (Number.isFinite(o.maxFlick)) i = clamp(i, from - o.maxFlick, from + o.maxFlick);
        if (!looped()) i = clamp(i, 0, n() - 1);
      }
      decide(i, reason, v);
      if (instant) t.position = t.landing;
      go(instant);
    },
    to(index, { reason = "api", instant = false, velocity, nearest: near = true } = {}) {
      if (!alive || !n() || t.mode === "held") return;
      let i = Math.round(index);
      if (looped() && near) {
        const c = n(), base = t.mode === "spring" ? t.landing : t.position;
        const k = Math.round((base - pointAt(mod(i, c))) / o.period);
        i = mod(i, c) + k * c;
      } else if (!looped()) i = clamp(i, 0, n() - 1);
      // already resting there: nothing to do (no frame, no callback)
      if (t.mode === "rest" && i === t.unbounded && Math.abs(t.position - pointAt(i)) < REST_X) return;
      decide(i, reason, velocity ?? (t.mode === "spring" ? t.velocity : 0));
      if (instant) t.position = t.landing;
      go(instant);
    },
    step(delta, opts = {}) {
      if (!n() || t.mode === "held") return;
      const i0 = t.mode === "spring" ? t.unbounded : nearest(t.position);
      api.to(looped() ? i0 + delta : clamp(i0 + delta, 0, n() - 1), { ...opts, nearest: false });
    },
    jump(x) {
      halt(tick);
      t.position = x;
      t.velocity = 0;
      if (n()) { t.unbounded = nearest(x); t.landing = x; }
      t.mode = "rest";
      t.held = false;
      paint();
      motion(false);
    },
    destroy() {
      alive = false;
      halt(tick);
      o.onFrame = o.onTarget = o.onRest = o.onMotion = null;
    },
  };
  Object.assign(o, options);
  if (n()) { t.landing = t.position = pointAt(0); }
  return api;
}

/* -------------------------------------------------------------------------------------------------------------------
   bindDrag: a pointer gesture that decides its direction in its first few pixels.
   ------------------------------------------------------------------------------------------------------------------- */
const EDITABLE = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="slider"]';
export function bindDrag(el, { axis = "x", slop = 6, ignore, enabled = () => true, onPress, onStart, onMove, onEnd } = {}) {
  if (!el || typeof window === "undefined") return () => {};
  let g = null, swallow = false;
  const skip = ignore ? EDITABLE + "," + ignore : EDITABLE;
  const off = () => {
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", cancel, true);
  };
  const down = (e) => {
    swallow = false;
    if (g || !enabled() || (e.button != null && e.button !== 0) || e.isPrimary === false) return;
    const target = e.target;
    if (target?.closest?.(skip) && el.contains(target.closest(skip))) return;
    const caught = !!onPress?.(e);
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, live: caught, caught, samples: [{ t: e.timeStamp || performance.now(), x: e.clientX, y: e.clientY }] };
    if (caught) onStart?.(e);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", cancel, true);
  };
  function move(e) {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.live) {
      if (Math.hypot(dx, dy) < slop) return;
      const across = axis === "x" ? Math.abs(dy) > Math.abs(dx) : axis === "y" ? Math.abs(dx) > Math.abs(dy) : false;
      if (across) { off(); g = null; return; }   // the page's scroll, not ours
      g.live = true;
      try { el.setPointerCapture?.(e.pointerId); } catch { /* the pointer may already be gone */ }
      try { window.getSelection?.()?.removeAllRanges(); } catch { /* nothing selected */ }
      onStart?.(e);
    }
    const now = e.timeStamp || performance.now(), s = g.samples;
    s.push({ t: now, x: e.clientX, y: e.clientY });
    while (s.length > 2 && now - s[0].t > 80) s.shift();
    onMove?.({ dx, dy, e });
  }
  const finish = (e, cancelled) => {
    if (!g || e.pointerId !== g.id) return;
    off();
    const d = g;
    g = null;
    try { el.releasePointerCapture?.(e.pointerId); } catch { /* released already */ }
    if (!d.live) return;
    // the release speed, from the last 80ms of the pointer; nothing if it stood still before letting go
    const s = d.samples, now = e.timeStamp || performance.now(), a = s[0], z = s[s.length - 1];
    let vx = 0, vy = 0;
    if (!cancelled && s.length > 1 && now - z.t <= 50) {
      const span = Math.max(0.01, (z.t - a.t) / 1000);
      vx = (z.x - a.x) / span; vy = (z.y - a.y) / span;
    }
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y) >= slop || d.caught;
    swallow = moved || d.caught;
    onEnd?.({ vx, vy, moved, cancelled: !!cancelled, caught: d.caught, e });
  };
  const up = (e) => finish(e, false);
  const cancel = (e) => finish(e, true);
  const click = (e) => {
    if (!swallow) return;
    swallow = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const key = () => { swallow = false; };
  const nodrag = (e) => { if (enabled()) e.preventDefault(); };
  el.addEventListener("pointerdown", down);
  el.addEventListener("click", click, true);
  el.addEventListener("keydown", key, true);
  el.addEventListener("dragstart", nodrag);
  return () => {
    off();
    g = null;
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("click", click, true);
    el.removeEventListener("keydown", key, true);
    el.removeEventListener("dragstart", nodrag);
  };
}

/* -------------------------------------------------------------------------------------------------------------------
   bindWheel: a sideways trackpad swipe or Shift + wheel as one gesture, ended as soon as its push fades.
   ------------------------------------------------------------------------------------------------------------------- */
export function bindWheel(el, { enabled = () => true, canTake = () => true, onStart, onMove, onEnd, idle = 140 } = {}) {
  if (!el || typeof window === "undefined") return () => {};
  let state = "idle", total = 0, peak = 0, fading = 0, count = 0, samples = [], timer = 0;
  const end = () => {
    timer = 0;
    if (state === "follow") land();
    state = "idle";
  };
  const land = () => {
    const now = performance.now();
    while (samples.length > 2 && now - samples[0].t > 100) samples.shift();
    let v = 0;
    if (samples.length > 1) {
      const a = samples[0], z = samples[samples.length - 1];
      v = (z.x - a.x) / Math.max(0.016, (z.t - a.t) / 1000);
    }
    state = "landing";
    onEnd?.(v, total);
  };
  const wheel = (e) => {
    if (!enabled()) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth || 400 : 1;
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.shiftKey && Math.abs(dx) < Math.abs(dy)) { dx = dy; dy = 0; }
    if (Math.abs(dx) <= Math.abs(dy)) return;   // a vertical wheel is the page's
    if (state === "idle") {
      if (!canTake(dx)) return;
      state = "follow"; total = 0; peak = 0; fading = 0; count = 0; samples = [];
      onStart?.();
    }
    e.preventDefault();
    if (timer) clearTimeout(timer);
    timer = setTimeout(end, idle);
    if (state !== "follow") return;   // the fading momentum of a gesture already landed
    total += dx;
    count++;
    const now = performance.now();
    samples.push({ t: now, x: total });
    onMove?.(total);
    const m = Math.abs(dx);
    if (m > peak) { peak = m; fading = 0; }
    else if (count > 3 && m < peak * 0.5) { if (++fading >= 2) land(); }
  };
  el.addEventListener("wheel", wheel, { passive: false });
  return () => {
    el.removeEventListener("wheel", wheel);
    if (timer) clearTimeout(timer);
    timer = 0;
  };
}
