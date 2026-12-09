// Component search: whole-word matching over weighted fields, with stopwords,
// light stemming, synonym expansion and IDF so common words count for less.

const STOP = new Set(
  "a an and are as at be but by can do for from get give has have i in into is it its let lets like make me my need of on or our over so some something that the their them then there these they this to up us use want way we what when where which while who will with without you your users user people someone thing things tool tools".split(" ")
);

// query word -> extra words that mean the same job (read through SYNONYM below, never by name:
// a plain object also answers to "constructor", "toString" and the rest it inherits)
const SYNONYMS = {
  browse: ["explore", "gallery", "showcase", "collection"],
  explore: ["browse", "gallery"],
  collection: ["gallery", "portfolio", "drop", "set"],
  art: ["gallery", "artwork", "portfolio"],
  photo: ["gallery", "image"],
  image: ["gallery", "photo"],
  pick: ["choose", "select", "selection", "picker"],
  choose: ["pick", "select", "selection", "picker"],
  select: ["pick", "choose", "selection", "picker"],
  plan: ["pricing", "tier", "billing"],
  price: ["pricing", "plan", "billing"],
  subscription: ["pricing", "billing", "plan", "seat"],
  cost: ["pricing", "calculator"],
  switch: ["tab", "toggle", "switcher", "segmented"],
  switcher: ["tab", "toggle", "segmented"],
  section: ["tab", "view"],
  nav: ["navigation", "tab"],
  menu: ["navigation", "tab", "dock"],
  dock: ["magnify", "icon"],
  zoom: ["magnify", "lens"],
  logo: ["grid", "wall"],
  membership: ["card", "tier", "loyalty", "pass"],
  pass: ["card", "membership", "ticket"],
  ticket: ["card", "pass"],
  reward: ["loyalty", "card", "referral"],
  spin: ["3d", "carousel", "rotate"],
  rotate: ["3d", "carousel", "spin"],
  slider: ["carousel"],
  carousel: ["slider", "gallery"],
  team: ["seat"],
  testimonial: ["quote", "review"],
  theme: ["template", "picker"],
  hold: ["press", "long"],
  slide: ["swipe", "drag"],
  swipe: ["slide", "drag"],
  clipboard: ["copy"],
  copy: ["clipboard"],
  like: ["reaction", "heart", "favourite"],
  heart: ["like", "reaction"],
  favourite: ["like", "heart", "reaction"],
  favorite: ["like", "heart", "reaction"],
  upvote: ["reaction", "like"],
  fab: ["floating", "speed", "dial"],
  add: ["create"],
  dropdown: ["menu", "split", "caret"],
  glow: ["beam", "border"],
  glowing: ["beam", "glow", "border"],
  magnet: ["magnetic", "attract"],
  accident: ["accidental", "destructive", "safety"],
  delete: ["destructive", "danger"],
  editor: ["formatting", "toolbar"],
  main: ["primary"],
  field: ["input"],
  input: ["field"],
  form: ["input", "field"],
  textbox: ["input", "text"],
  code: ["otp", "verification"],
  digit: ["otp", "code", "pin"],
  texted: ["sms", "code"],
  auth: ["verification", "2fa", "otp"],
  "2fa": ["otp", "verification"],
  strength: ["password"],
  toggle: ["switch"],
  notification: ["notification", "setting"],
  setting: ["switch", "toggle", "preference"],
  option: ["choice", "radio"],
  several: ["multiple", "checkbox"],
  interest: ["multiple", "checkbox", "choice"],
  guest: ["quantity", "stepper"],
  many: ["quantity", "count", "number"],
  quantity: ["stepper", "counter"],
  star: ["rating"],
  review: ["rating", "star"],
  rate: ["rating"],
  filter: ["range"],
  min: ["range"],
  max: ["range"],
};

const SYNONYM = new Map(Object.entries(SYNONYMS));

// A query is a need in plain words. No honest one is longer than this; what is past it is not read,
// so the work done and the size of the answer do not grow with what was sent.
export const MAX_QUERY = 400;   // characters
const MAX_TERMS = 40;           // words left after the stop words

export function stem(w) {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && /(sses|shes|ches|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  return w;
}

export const tokenize = (s) =>
  String(s).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);

const FIELDS = { name: 5, intents: 4, tags: 3, description: 1.5, usage: 1 };

function index(components) {
  const docs = components.map((m) => {
    const f = {
      name: tokenize(m.name),
      intents: tokenize((m.intents ?? []).join(" ")),
      tags: tokenize([...m.tags, m.category ?? "", m.subcategory ?? "", m.kind === "bands" ? "band section" : ""].join(" ")),
      description: tokenize(m.description),
      usage: tokenize(m.usage),
    };
    const all = new Set(Object.values(f).flat());
    return { m, f: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, new Set(v)])), all };
  });
  const df = new Map();
  for (const d of docs) for (const t of d.all) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  const idf = (t) => Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
  return { docs, idf };
}

// minScore 3: real matches start around 5.7, single weak word hits sit below 2 (see search.test.mjs)
const NATIVE_NUDGE = 0.85;
const MOBILE_CUES = new Set(["native", "react-native", "expo", "ios", "android", "mobile", "iphone", "ipad", "phone", "app"].map((w) => stem(w)));

export function search(components, query, { minScore = 3 } = {}) {
  const { docs, idf } = index(components);
  const terms = tokenize(String(query ?? "").slice(0, MAX_QUERY)).slice(0, MAX_TERMS);
  const mobile = terms.some((t) => MOBILE_CUES.has(t));
  // each query term contributes its best match: itself (1.0) or a synonym (0.6)
  const expansions = terms.map((t) => [
    [t, 1],
    ...(SYNONYM.get(t) ?? []).map((s) => [stem(s), 0.6]),
  ]);

  const results = docs.map((d) => {
    let score = 0;
    const why = [];
    for (const exp of expansions) {
      let best = 0, bestWhy = null;
      for (const [term, w] of exp)
        for (const [field, weight] of Object.entries(FIELDS))
          if (d.f[field].has(term)) {
            const s = weight * w * idf(term);
            if (s > best) { best = s; bestWhy = `${term}@${field}`; }
          }
      score += best;
      if (bestWhy) why.push(bestWhy);
    }
    // reward covering more of the query, not just one strong word
    const coverage = why.length / Math.max(1, terms.length);
    // a query with no mobile cue is most likely for the web: native components step back a little
    const nudge = d.m.platform === "native" && !mobile ? NATIVE_NUDGE : 1;
    return { m: d.m, score: +(score * (0.5 + 0.5 * coverage) * nudge).toFixed(2), why };
  });

  return results.filter((r) => r.score >= minScore).sort((a, b) => b.score - a.score);
}
