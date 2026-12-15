// Minimal Chrome DevTools Protocol driver shared by probe.mjs and previews.mjs.
// One headless Chrome, real time (not virtual time), so rAF-driven layout settles like it does for people.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, openSync, closeSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

export const BASE = process.env.TWEENSMITH_URL ?? "http://localhost:5181";
export const CHROME = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));

// Every browser this process starts is tracked and closed when the process ends, however it ends: close(), normal
// exit, a thrown error, SIGINT/SIGTERM/SIGHUP, or the parent going away. For SIGKILL, where no handler runs, a small
// detached watchdog shell waits for this process to vanish and then kills the browser's process group and deletes its
// profile. Only browsers started here are touched: each is killed by its own pid / process group.
const live = new Set();
function reap(b) {
  if (!live.delete(b)) return;
  try { process.kill(-b.proc.pid, "SIGKILL"); } catch { try { b.proc.kill("SIGKILL"); } catch {} }
  try { b.watchdog?.kill("SIGKILL"); } catch {}
  try { rmSync(b.profile, { recursive: true, force: true }); } catch {}
}
const reapAll = () => { for (const b of [...live]) reap(b); };
let hooked = false;
function hook() {
  if (hooked) return; hooked = true;
  process.on("exit", reapAll); // also runs after an uncaught exception
  for (const [sig, n] of [["SIGINT", 2], ["SIGTERM", 15], ["SIGHUP", 1]]) process.on(sig, () => { reapAll(); process.exit(128 + n); });
  // orphaned (parent died, launchd adopted us): nobody is waiting for the result, so stop. A rig meant to outlive
  // its shell (nohup, & then exit, disown) sets TWEENSMITH_CDP_ORPHAN=keep; the exit and signal handlers still apply.
  if (process.env.TWEENSMITH_CDP_ORPHAN === "keep") return;
  const ppid = process.ppid;
  setInterval(() => { if (process.ppid !== ppid) { reapAll(); process.exit(1); } }, 2000).unref();
}

export async function launch({ width = 1280, height = 800 } = {}) {
  if (!CHROME) throw new Error("Chrome not found. Set CHROME=/path/to/chrome");
  // ask the system for a free port: a random one collides when several probes start together, and a probe then
  // attaches to another probe's browser and reads its page
  const port = await new Promise((resolve, reject) => { const srv = createServer(); srv.once("error", reject); srv.listen(0, "127.0.0.1", () => { const { port } = srv.address(); srv.close(() => resolve(port)); }); });
  const profile = mkdtempSync(join(tmpdir(), "tweensmith-cdp-"));
  hook();
  // detached: Chrome leads its own process group, so killing -pid takes its helper processes with it
  // Chrome's own messages go to a file beside its profile, so a start that fails can say why. A file, not a pipe: a
  // pipe would hold this process open. Beside, not inside: an early exit deletes the profile before it can be read.
  const log = profile + ".log", fd = openSync(log, "w");
  const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`, "about:blank"], { stdio: ["ignore", "ignore", fd], detached: true });
  closeSync(fd);
  proc.unref();
  const b = { proc, profile };
  live.add(b);
  proc.once("exit", () => { live.delete(b); try { b.watchdog?.kill("SIGKILL"); } catch {} try { rmSync(profile, { recursive: true, force: true }); } catch {} });
  b.watchdog = spawn("/bin/sh", ["-c", 'while kill -0 "$1" 2>/dev/null && kill -0 "$2" 2>/dev/null; do sleep 1; done; kill -9 -"$2" 2>/dev/null; kill -9 "$2" 2>/dev/null; rm -rf "$3"', "watchdog", String(process.pid), String(proc.pid), profile], { stdio: "ignore", detached: true });
  b.watchdog.unref();
  // up to 30 seconds: a shared CI machine has been seen to need more than 9 for a cold start
  let target, exited = null;
  proc.once("exit", (code, signal) => { exited = signal ?? code; });
  for (let i = 0; i < 200 && !target && exited === null; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
  }
  if (!target) {
    let said = "";
    try { said = readFileSync(log, "utf8").trim().split("\n").slice(-12).join("\n"); } catch {}
    reap(b);
    try { rmSync(log, { force: true }); } catch {}
    throw new Error(`Chrome did not start ${exited === null ? "within 30 seconds" : `(it exited: ${exited})`}${said ? `; it said:\n${said}` : ""}`);
  }
  try { rmSync(log, { force: true }); } catch {}   // Chrome keeps writing to it, unseen, until it exits
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const events = [];
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
    else if (msg.method) events.push(msg);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }); // focus events fire although headless

  const page = {
    profile,
    send,
    events,
    viewport: (w, h, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile }),
    reducedMotion: (on) => send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: on ? "reduce" : "no-preference" }] }),
    async goto(path, settle = 600) {
      events.length = 0;
      await send("Page.navigate", { url: `${BASE}/${path.replace(/^\//, "")}` });
      for (let i = 0; i < 100 && !events.some((e) => e.method === "Page.loadEventFired"); i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, settle));
    },
    async evaluate(expression) {
      const res = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, replMode: true, userGesture: true });
      if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails.text);
      return res.result?.result?.value;
    },
    async screenshot() { return Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"); },
    errors: () => events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
      .map((e) => e.params.exceptionDetails?.exception?.description ?? e.params.args?.map((a) => a.value ?? a.description).join(" ")),
    async close() { try { ws.close(); } catch {} reap(b); await new Promise((r) => setTimeout(r, 300)); try { rmSync(profile, { recursive: true, force: true }); } catch {} },
  };
  return page;
}
