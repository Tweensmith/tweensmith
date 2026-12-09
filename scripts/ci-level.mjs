// node scripts/ci-level.mjs [componentsDir] [--tier=free|pro|all]
// Runs the level audit (scripts/level.mjs) for levels 1 and 2 and exits 1 if any web component fails a rule the
// script can see. level.mjs itself only reports and always exits 0, so continuous integration runs this instead.
// Default --tier=free: the components that are public; pass --tier=all to hold every component to it.
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const dir = resolve(args.find((a) => !a.startsWith("--")) ?? join(ROOT, "components"));
const tier = args.find((a) => a.startsWith("--tier="))?.slice(7) ?? "free";

const run = (level) => JSON.parse(execFileSync(process.execPath, [join(ROOT, "scripts", "level.mjs"), dir, "--json", `--level=${level}`], { encoding: "utf8", maxBuffer: 64 << 20 }));
const rows = run(2).filter((r) => tier === "all" || r.tier === tier);
let fail = 0;
for (const r of rows) {
  const why = [];
  if (r.error) why.push(r.error);
  else {
    if (!r.pass) why.push(`level 1 (ref ${r.ref}, rest ${r.rest}, documented ${r.documented}, demo ${r.demo}, controlled ${r.controlled}, disabled ${r.disabled}${r.undocumented?.length ? `, undocumented: ${r.undocumented.join(", ")}` : ""})`);
    if (r.level2 && !r.level2.pass) why.push(`level 2 (${Object.entries(r.level2).filter(([k, v]) => v === false && k !== "pass" && k !== "hero").map(([k]) => k).join(", ") || "see level.mjs --level=2"})`);
  }
  if (why.length) { fail++; console.log(`✗ ${r.slug}: ${why.join("; ")}`); }
}
console.log(`${rows.length - fail}/${rows.length} ${tier === "all" ? "" : tier + " "}components pass levels 1 and 2 (the rules a script can see)`);
process.exit(fail || !rows.length ? 1 : 0);
