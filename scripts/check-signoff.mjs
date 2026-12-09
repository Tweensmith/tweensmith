// node scripts/check-signoff.mjs <base> <head>
// The sign-off check (Developer Certificate of Origin, https://developercertificate.org): every commit in
// base..head, merges aside, must carry a line "Signed-off-by: Name <email>" whose email is the commit author's.
// `git commit -s` adds the line. Run by the workflow on every pull request.
import { execFileSync } from "node:child_process";

const [base, head] = process.argv.slice(2);
if (!base || !head) { console.log("usage: node scripts/check-signoff.mjs <base> <head>"); process.exit(2); }
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 64 << 20 });
const log = git("log", "--no-merges", "--format=%H%x00%an%x00%ae%x00%B%x1e", `${base}..${head}`);
const commits = log.split("\x1e").map((c) => c.replace(/^\n/, "")).filter(Boolean).map((c) => {
  const [sha, name, email, body] = c.split("\x00");
  return { sha, name, email, body: body ?? "" };
});
const bad = [];
for (const c of commits) {
  const signers = [...c.body.matchAll(/^Signed-off-by:\s*(.+?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/gim)].map((m) => m[2].toLowerCase());
  if (!signers.length) bad.push(`${c.sha.slice(0, 10)} ${c.body.split("\n")[0].slice(0, 60)}: no Signed-off-by line`);
  else if (!signers.includes(c.email.toLowerCase())) bad.push(`${c.sha.slice(0, 10)} ${c.body.split("\n")[0].slice(0, 60)}: signed off by someone other than its author`);
}
for (const b of bad) console.log(`✗ ${b}`);
if (bad.length) {
  console.log(`\n${bad.length} of ${commits.length} commits are not signed off. Sign every commit with "git commit -s".`);
  console.log(`To sign the commits already on this branch: git rebase --signoff ${base} && git push --force-with-lease`);
  process.exit(1);
}
console.log(`${commits.length} commits, all signed off by their authors`);
