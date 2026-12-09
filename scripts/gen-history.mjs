// node scripts/gen-history.mjs [--check] [--changed <base> <head>]
// The version and change history of each component, one file per component: history/<slug>.json (format in
// history/README.md).
//   (no flag)                  creates the file for every component that has none, with its first entry: kind
//                              "added", the kit's current version, and the date from meta.json "added" (or, for a
//                              component older than that field, the day git first saw its meta.json). Files that
//                              exist are never rewritten: after the first entry, history is written by hand.
//   --check                    writes nothing; fails if a component has no file or a file breaks the format.
//   --changed <base> <head>    for a pull request: fails if a component's files changed between the two commits
//                              while its history file did not gain an entry.
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HISTORY = join(ROOT, "history");
const args = process.argv.slice(2);
const read = (p) => readFileSync(p, "utf8");
const KINDS = ["added", "changed", "fixed", "deprecated", "removed", "accessibility", "motion"];
const SCOPES = ["kit"];
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const git = (...a) => { try { return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };

const components = [];
for (const base of ["components", "native/components"]) {
  const dir = join(ROOT, base);
  if (!existsSync(dir)) continue;
  for (const slug of readdirSync(dir)) {
    if (slug.startsWith("_") || slug.startsWith(".") || !existsSync(join(dir, slug, "meta.json"))) continue;
    components.push({ slug, base, meta: JSON.parse(read(join(dir, slug, "meta.json"))) });
  }
}
components.sort((a, b) => a.slug.localeCompare(b.slug));
// a web component and its native twin share a slug only if they are one component; two different ones must not
const seen = new Map();
for (const c of components) { if (seen.has(c.slug)) { console.log(`✗ ${c.slug} exists in both ${seen.get(c.slug)} and ${c.base}: history files are keyed by slug`); process.exit(1); } seen.set(c.slug, c.base); }

function validate(slug, h) {
  const errs = [];
  if (h.slug !== slug) errs.push(`"slug" is ${JSON.stringify(h.slug)}`);
  if (!SEMVER.test(h.since ?? "")) errs.push(`"since" must be a version like "0.1.0"`);
  if (!Array.isArray(h.changes) || !h.changes.length) { errs.push(`"changes" must list at least the "added" entry`); return errs; }
  h.changes.forEach((c, i) => {
    const at = `changes[${i}]`;
    if (!SEMVER.test(c.version ?? "")) errs.push(`${at}.version must be a version like "0.1.0"`);
    if (!DATE.test(c.date ?? "") || !Number.isFinite(Date.parse(c.date))) errs.push(`${at}.date must be a date like "2026-11-22"`);
    if (!KINDS.includes(c.kind)) errs.push(`${at}.kind must be one of ${KINDS.join(", ")}`);
    if (typeof c.summary !== "string" || !c.summary.trim() || /\n/.test(c.summary)) errs.push(`${at}.summary must be one sentence`);
    // optional: "scope": "kit" marks one change made across the whole kit (a sweep), not to this component alone
    if ("scope" in c && !SCOPES.includes(c.scope)) errs.push(`${at}.scope must be ${SCOPES.map((s) => JSON.stringify(s)).join(" or ")} (or left out)`);
    const extra = Object.keys(c).filter((k) => !["version", "date", "kind", "summary", "scope"].includes(k));
    if (extra.length) errs.push(`${at} has unknown fields: ${extra.join(", ")}`);
    if (i > 0 && c.date > h.changes[i - 1].date) errs.push(`${at} is newer than the entry above it: newest first`);
  });
  const last = h.changes[h.changes.length - 1];
  if (last.kind !== "added") errs.push(`the oldest entry must be kind "added"`);
  if (last.version !== h.since) errs.push(`"since" (${h.since}) must equal the oldest entry's version (${last.version})`);
  if (h.changes.filter((c) => c.kind === "added").length > 1) errs.push(`only one "added" entry`);
  return errs;
}

if (args[0] === "--changed") {
  const [, baseRef, headRef] = args;
  if (!baseRef || !headRef) { console.log("usage: node scripts/gen-history.mjs --changed <base> <head>"); process.exit(2); }
  const diff = git("diff", "--name-only", `${baseRef}...${headRef}`) ?? git("diff", "--name-only", baseRef, headRef);
  if (diff === null) { console.log("✗ git diff failed"); process.exit(1); }
  const prefix = (git("rev-parse", "--show-prefix") ?? "").trim();   // the kit may sit in a subfolder of the repository
  const changed = diff.split("\n").filter(Boolean).map((f) => (prefix && f.startsWith(prefix) ? f.slice(prefix.length) : f));
  const touched = new Set(changed.map((f) => f.match(/^(?:native\/)?components\/([a-z0-9-]+)\//)?.[1]).filter((s) => s && !s.startsWith("_")));
  const entries = (ref, slug) => { const t = git("show", `${ref}:${prefix}history/${slug}.json`); try { return t ? JSON.parse(t).changes.length : 0; } catch { return 0; } };
  const missing = [...touched].filter((slug) => seen.has(slug) && entries(headRef, slug) <= entries(baseRef, slug));
  for (const s of missing) console.log(`✗ ${s}: its files changed, but history/${s}.json has no new entry`);
  console.log(`${touched.size} components changed · ${missing.length ? missing.length + " without a history entry" : "each has a history entry"}`);
  process.exit(missing.length ? 1 : 0);
}

if (args.includes("--check")) {
  let bad = 0;
  for (const c of components) {
    const p = join(HISTORY, `${c.slug}.json`);
    if (!existsSync(p)) { bad++; console.log(`✗ ${c.slug}: no history/${c.slug}.json (run node scripts/gen-history.mjs)`); continue; }
    let h; try { h = JSON.parse(read(p)); } catch (e) { bad++; console.log(`✗ history/${c.slug}.json: ${e.message}`); continue; }
    for (const e of validate(c.slug, h)) { bad++; console.log(`✗ history/${c.slug}.json: ${e}`); }
  }
  const stray = existsSync(HISTORY) ? readdirSync(HISTORY).filter((f) => f.endsWith(".json") && !seen.has(f.slice(0, -5))) : [];
  for (const f of stray) { bad++; console.log(`✗ history/${f}: no component has this slug`); }
  console.log(`${components.length} components · ${bad ? bad + " problems" : "every history file is valid"}`);
  process.exit(bad ? 1 : 0);
}

// seed
const version = JSON.parse(read(join(ROOT, "package.json"))).version;
mkdirSync(HISTORY, { recursive: true });
let made = 0;
const fromGit = [];
for (const c of components) {
  const p = join(HISTORY, `${c.slug}.json`);
  if (existsSync(p)) continue;
  let date = c.meta.added;
  if (!date) {
    const log = git("log", "--diff-filter=A", "--format=%as", "--", `${c.base}/${c.slug}/meta.json`);
    date = log?.trim().split("\n").filter(Boolean).pop();
    if (date) fromGit.push(c.slug);
  }
  if (!date) { console.log(`✗ ${c.slug}: meta.json has no "added" and git has no record of it; set "added" first`); process.exitCode = 1; continue; }
  const h = { slug: c.slug, since: version, changes: [{ version, date, kind: "added", summary: `First version of ${c.meta.name}.` }] };
  const errs = validate(c.slug, h);
  if (errs.length) { console.log(`✗ ${c.slug}: ${errs.join("; ")}`); process.exitCode = 1; continue; }
  writeFileSync(p, JSON.stringify(h, null, 2) + "\n");
  made++;
}
console.log(`${components.length} components · ${made} history files created (${made - fromGit.length} dated from "added", ${fromGit.length} from git) · existing files left as they are`);
