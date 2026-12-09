// sharedReach(root) -> sorted list of the files in components/_shared that the free web components need: the
// ones a free component imports, and the ones those import in turn. A shared file only Pro components use is
// not in it, so the public tree, the runtime package and types/runtime leave it out.
// Used by gen-types.mjs, build-runtime.mjs and public-tree.mjs, so all three agree on the same set.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const SOURCE = /(?<!\.d)\.(jsx?|tsx?)$/;   // not a declaration file: the public repository keeps those beside the code
const importsOf = (src) => [
  ...src.matchAll(/^\s*(?:import|export)\s[^;]*?\sfrom\s+["']([^"']+)["']/gm),
  ...src.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
  ...src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
].map((m) => m[1]);

export function sharedReach(root) {
  const components = join(root, "components");
  const shared = join(components, "_shared");
  const files = readdirSync(shared).filter((f) => SOURCE.test(f));
  // "./x", "./x.js" or "../_shared/x.jsx" -> the shared file it names, or null
  const resolveName = (spec) => {
    const base = spec.split("/").pop();
    return files.find((f) => f === base || f.replace(SOURCE, "") === base.replace(SOURCE, "")) ?? null;
  };
  const reached = new Set();
  const visit = (f) => {
    if (!f || reached.has(f)) return;
    reached.add(f);
    for (const spec of importsOf(readFileSync(join(shared, f), "utf8"))) if (spec.startsWith("./")) visit(resolveName(spec));
  };
  for (const d of readdirSync(components)) {
    if (d.startsWith("_") || d.startsWith(".") || !existsSync(join(components, d, "meta.json"))) continue;
    const meta = JSON.parse(readFileSync(join(components, d, "meta.json"), "utf8"));
    if (meta.tier !== "free" || meta.platform === "native") continue;
    for (const f of readdirSync(join(components, d)).filter((f) => SOURCE.test(f)))
      for (const spec of importsOf(readFileSync(join(components, d, f), "utf8"))) if (spec.startsWith("../_shared/")) visit(resolveName(spec));
  }
  return [...reached].sort();
}
