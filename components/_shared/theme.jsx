"use client";
// <Theme> sets the --ts-* variables for everything inside it and carries the stylesheet of every component that
// has been imported, so a server-rendered page arrives styled. useStyles is how a component gets its CSS (for
// :hover, :focus-visible and other things inline styles can't express) when no <Theme> above it has it; a
// component renders what useStyles returns, which is how the CSS still reaches a server that loads components late.
import { Fragment, createContext, isValidElement, useContext, useEffect, useInsertionEffect, useLayoutEffect, useRef, useSyncExternalStore, version as reactVersion } from "react";
import * as ReactAll from "react";
import { THEMES, themeVars } from "./themes.js";

export { THEMES, themeVars };

// The locale every number and date is formatted in. One fixed value, so the server and the browser write the same
// text whatever their own locales are. `<Theme locale="de-DE">` sets it for everything inside; a Theme with no
// `locale` keeps the one above it; outside any Theme it is "en-US". A component that has its own `locale` prop
// calls useLocale(locale), so the prop wins; one without calls useLocale(). Every Intl / toLocale… call gets it.
const LocaleContext = createContext("en-US");
export function useLocale(own) {
  const inherited = useContext(LocaleContext);
  return own ?? inherited;
}

// The direction a Theme set: "ltr" or "rtl" from its `dir` prop or its Phrasebook, else null. A component that
// lays out by direction reads useDir() first, so a server-rendered page arrives mirrored, and when it is null reads
// the computed style after mount, as it did before.
const DirContext = createContext(null);
export function useDir() {
  return useContext(DirContext);
}

// True while an input method (Japanese, Chinese, Korean) is still composing: the Enter that picks a word and the
// Escape that cancels one belong to it. A key handler on a text box returns first: `if (isComposing(e)) return;`.
// keyCode 229 catches Safari, which ends the composition before that Enter arrives.
// Android keyboards send 229 for ordinary keys too, with the key named: Backspace, Delete and Tab are never an input
// method's, so they are not counted.
export const isComposing = (e) => !!(e?.nativeEvent?.isComposing || e?.isComposing ||
  ((e?.keyCode === 229 || e?.nativeEvent?.keyCode === 229) && !/^(Backspace|Delete|Tab)$/.test(e?.key ?? "")));

// The words a component shows. Each component keeps its English in a table and reads every word through
// usePhrases(slug, english, own), which returns say(key, vars). say takes the first of: the component's own prop
// (`labels` or `messages`), the Phrasebook's entry for the component then its `common` section, the English table.
// A Phrasebook is { lang, dir?, common?, [slug]: { key: value } }; `<Theme phrasebook>` takes one or an array, and
// a later book wins over an earlier one. A value is a string with {name} filled from vars; an object of plural forms
// ({ one, other }, and zero/two/few/many where a language has them) picked by vars.count; or, from an app's own
// prop, a function, called with the arguments the component passes after vars (or with vars when it passes none).
const PhraseContext = createContext(null);
const RTL_LANGS = /^(ar|he|fa|ur|ps|sd|ug|yi|dv|ckb)(-|$)/i;
const RULES = new Map();
function pluralRules(lang) {
  let r = RULES.get(lang);
  if (!r) {
    try { r = new Intl.PluralRules(lang); } catch { r = new Intl.PluralRules("en"); }
    RULES.set(lang, r);
  }
  return r;
}
function fill(text, vars) {
  return typeof text === "string" && vars ? text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m)) : text;
}
function form(entry, vars, lang) {
  if (!entry || typeof entry !== "object" || isValidElement(entry) || Array.isArray(entry)) return entry;
  const n = Number(vars?.count);
  if (!Number.isFinite(n)) return entry.other;
  if (n === 0 && entry.zero != null) return entry.zero;
  return entry[pluralRules(lang).select(n)] ?? entry.other;
}
export function usePhrases(slug, english, own) {
  const ctx = useContext(PhraseContext);
  const locale = useContext(LocaleContext);
  const books = ctx?.books;
  return (key, vars, ...args) => {
    let v = own?.[key], lang = ctx?.lang || locale;
    if (v === undefined && books) {
      for (let i = books.length - 1; i >= 0 && v === undefined; i--) {
        const b = books[i];
        v = b?.[slug]?.[key] ?? b?.common?.[key];
        if (v !== undefined) lang = b.lang || lang;
      }
    }
    if (v === undefined) { v = english?.[key]; lang = "en"; }
    if (typeof v === "function") return args.length ? v(...args) : v(vars);
    return fill(form(v, vars, lang), vars);
  };
}

// The component the kit draws a link with: "a" unless `<Theme link={Link}>` names an app's own (a router's link,
// which takes `href` and the rest of an anchor's props). A component that draws a link takes `linkAs` and calls
// useLink(linkAs), so its own prop wins.
const LinkContext = createContext(null);
export function useLink(own) {
  const inherited = useContext(LinkContext);
  return own ?? inherited ?? "a";
}

// The type scale. Each kind has a size, weight, leading and tracking, read from --ts-type-‹kind›-‹property›, which a
// brand may set anywhere above (on the Theme, on a section), with the kit's own value when it is not set. Text reads
// every kind; a component that sets a title or running text at one of these sizes reads that kind's size, so a
// retuned scale moves the kit's headings with the brand's own.
export const TYPE_SCALE = {
  hero: { size: "76px", weight: "680", leading: "1", tracking: "-.05em" },
  display: { size: "44px", weight: "660", leading: "1.05", tracking: "-.05em" },
  h1: { size: "34px", weight: "650", leading: "1.1", tracking: "-.035em" },
  h2: { size: "28px", weight: "650", leading: "1.15", tracking: "-.03em" },
  h3: { size: "22px", weight: "650", leading: "1.2", tracking: "-.025em" },
  h4: { size: "18px", weight: "640", leading: "1.3", tracking: "-.015em" },
  h5: { size: "16px", weight: "620", leading: "1.3", tracking: "-.012em" },
  h6: { size: "14px", weight: "600", leading: "1.35", tracking: "-.01em" },
  lead: { size: "16px", weight: "400", leading: "1.5", tracking: "-.01em" },
  body: { size: "14px", weight: "400", leading: "1.5", tracking: "-.01em" },
  small: { size: "13px", weight: "400", leading: "1.45", tracking: "-.005em" },
  caption: { size: "12px", weight: "400", leading: "1.35", tracking: "0em" },
  eyebrow: { size: "11px", weight: "500", leading: "1.45", tracking: ".14em" },
  code: { size: "13px", weight: "400", leading: "1.5", tracking: "0em" },
};
/** `var(--ts-type-h3-size, 22px)`: one value of the scale, for a component's CSS. */
export const typeVar = (kind, property) => `var(--ts-type-${kind}-${property},${TYPE_SCALE[kind][property]})`;

// Every component's CSS, by id, in the order the components were imported. A component file registers its CSS
// once, at the top level, beside the constant: registerStyles("ts-button", CSS). Registering is what lets <Theme>
// write the CSS into the server's HTML; an effect cannot, because effects do not run on the server.
const REGISTRY = new Map();
const listeners = new Set();
let version = 0;
let built = null;

export function registerStyles(id, css) {
  if (REGISTRY.get(id) === css) return;
  REGISTRY.set(id, css);
  version++;
  for (const tell of listeners) tell();   // a component loaded later (a lazy route, a hot update): Themes write it too
}

const subscribe = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };
const getVersion = () => version;
function sheetNow() {
  if (!built || built.version !== version) built = { version, byId: new Map(REGISTRY), css: [...REGISTRY.values()].join("\n") };
  return built;
}

// Whether the reader asks for reduced motion. Components read useReducedMotion() below, not the motion library's
// hook: a server cannot know the reader's setting and renders full motion, so while React hydrates that HTML the
// answer here is "no", and the reader's real answer arrives in the render right after. In a page rendered in the
// browser only, the real answer is there from the first render. It also follows the setting when it changes.
const RM_QUERY = "(prefers-reduced-motion: reduce)";
const canAsk = () => typeof matchMedia === "function";
const asksForLess = () => canAsk() && matchMedia(RM_QUERY).matches;
const no = () => false;
const yes = () => true;
const never = () => () => {};
function onAnswerChange(tell) {
  if (!canAsk()) return () => {};
  const mq = matchMedia(RM_QUERY);
  if (!mq.addEventListener) { mq.addListener(tell); return () => mq.removeListener(tell); }
  mq.addEventListener("change", tell);
  return () => mq.removeEventListener("change", tell);
}
// The answer of the Theme above; null outside any Theme.
const CalmContext = createContext(null);
// What the reader's setting is, and "no" while React hydrates server HTML.
const useAnswer = () => useSyncExternalStore(onAnswerChange, asksForLess, no);
// True only in the render that hydrates server HTML.
const useHydrating = () => useSyncExternalStore(never, no, yes);
export function useReducedMotion() {
  const themed = useContext(CalmContext);
  const alone = themed === null;
  // With no Theme above, the component finds out for itself. The stores below answer correctly only in the first
  // run of a render (a component that sets state while rendering is run again, and the second run would get the
  // reader's real answer in the middle of hydration), so the first run's "hydrating" is held until the commit.
  const hydrating = useSyncExternalStore(never, no, alone ? yes : no);
  const held = useRef(hydrating);
  useEffect(() => { held.current = false; }, []);
  const mine = useSyncExternalStore(alone ? onAnswerChange : never, alone ? asksForLess : no, no);
  return alone ? !held.current && mine : themed;
}

// Where focus is inside `root`, as something that can be found again after the content is rebuilt: its id, else
// its place among the elements of its kind (the third button stays the third button).
function focusIn(root) {
  const el = typeof document === "undefined" ? null : document.activeElement;
  if (!el || !root || el === root || !root.contains(el)) return null;
  return { id: el.id, tag: el.tagName, nth: [...root.getElementsByTagName(el.tagName)].indexOf(el) };
}
function refocus(root, was) {
  const el = (was.id && document.getElementById(was.id)) || root.getElementsByTagName(was.tag)[was.nth];
  if (el) el.focus({ preventScroll: true });
}

// What the nearest outermost <Theme> has written: { current: Map(id -> css) }. The object is the same for the
// Theme's whole life, so a component reads it when its effect runs and is not re-rendered when it changes.
const SheetContext = createContext(null);

// `buttonShape` sets one shape for every Button inside: "pill" rounds them fully, "rounded" gives them the preset's
// corner size, and leaving it out keeps whatever a Theme further out chose (the preset's corner size when none did).
const BUTTON_RADIUS = { pill: "999px", rounded: "var(--ts-radius-md)" };
// A Theme sets the variables on its own element and paints nothing, so what is behind it shows through: a section
// keeps its page's background. `page` says this Theme is the whole page: it paints the theme's background and is at
// least as tall as the screen. Give `body` no margin, or render the Theme as the body (`as="body"`). A look whose page
// is not the plain background (a tint, a grain, a wash) sets `--ts-page`, and the page is painted in that.
const PAGE = { background: "var(--ts-page, var(--ts-bg))", minHeight: "100dvh" };
// `dir` ("ltr" or "rtl") is written on the Theme's element and given to the components inside while they render.
// `phrasebook` (one book or an array) gives them their words; with one, the Theme also writes the book's `lang`, and
// its direction unless `dir` is given. A Theme inside another adds its books on top of the outer ones (its own win),
// so an app book and a section book stack. A Theme with neither, or an empty list, writes nothing and keeps what the
// Theme above it has.
// `link` names the component the kit draws links with (see useLink). `layer` puts the kit's CSS in a cascade layer
// of that name (`true` is "tweensmith"), so an app whose own CSS is in layers can order the kit below it; it is read
// by the outermost Theme, which writes the sheet. Left out, the kit's CSS is in no layer.
const asBooks = (pb) => (pb == null ? null : (Array.isArray(pb) ? pb : [pb]).filter(Boolean));
export function Theme({ preset = "tweensmith", mode = "dark", as: Tag = "div", locale, buttonShape, page = false, dir, phrasebook, link, layer, style, children, ...rest }) {
  const loc = useLocale(locale);
  const above = useContext(SheetContext);
  const phrasesAbove = useContext(PhraseContext);
  const dirAbove = useContext(DirContext);
  const linkAbove = useContext(LinkContext);
  const ownBooks = asBooks(phrasebook);
  const books = ownBooks?.length ? ownBooks : null;
  const lang = books?.length ? [...books].reverse().find((b) => b.lang)?.lang : undefined;
  const bookDir = books?.length ? [...books].reverse().find((b) => b.dir)?.dir ?? (lang ? (RTL_LANGS.test(lang) ? "rtl" : "ltr") : undefined) : undefined;
  // "auto" (or any other value) is still written on the element, as before, but gives the components no direction
  const ownDir = dir === "rtl" || dir === "ltr" ? dir : dir == null ? bookDir : undefined;
  // the same books keep the same value, so a phrasebook written inline does not re-render every reader
  const held = useRef(null);
  const all = books ? [...(phrasesAbove?.books ?? []), ...books] : null;
  const allLang = lang ?? phrasesAbove?.lang;
  if (all && !(held.current && held.current.lang === allLang && held.current.books.length === all.length && held.current.books.every((b, i) => b === all[i]))) held.current = { books: all, lang: allLang };
  const phrases = all ? held.current : phrasesAbove;
  const mine = useRef({ current: null, layer: null }).current;
  mine.layer = layer === true ? "tweensmith" : typeof layer === "string" && /^[A-Za-z_][\w.-]*$/.test(layer) ? layer : null;
  const tag = useRef(null);
  useSyncExternalStore(subscribe, getVersion, getVersion);
  // A reader who asks for reduced motion and gets a server-rendered page: the server drew the full-motion page, so
  // the reduced one cannot be hydrated onto it. Hydrate what the server sent, then build the content once more,
  // as a page rendered in the browser would have been from the start. Nothing moves in between: the entrance
  // animations have not painted a frame yet. Only the outermost Theme does it, once, and it puts focus back.
  const hydrating = useHydrating();
  const reduce = useAnswer();
  const born = useRef({ hydrated: hydrating, calm: null, focus: null }).current;
  if (!above && born.hydrated && !hydrating && born.calm === null) {
    born.calm = reduce;
    if (reduce) born.focus = focusIn(tag.current?.parentElement);
  }
  const life = born.calm ? "calm" : "live";
  useIsoLayoutEffect(() => {
    if (born.focus && tag.current) refocus(tag.current.parentElement, born.focus);
    born.focus = null;
  }, [life]);
  // Only the outermost Theme writes the sheet; one inside it is already covered.
  const sheet = above ? null : sheetNow();
  if (sheet) mine.current = sheet.byId;
  const css = sheet ? layered(sheet.css, mine.layer) : null;
  // Hydration keeps the server's text, and it stays for the page's life. The server had every component's CSS
  // registered when it drew the page; the browser may hydrate this Theme before the code of the components inside
  // it has loaded (a split bundle, a lazy route), with fewer sheets registered than the server wrote. Writing the
  // browser's shorter text then would take the CSS away from server-drawn components until their own code arrived:
  // they would stand unstyled and then fade in. So the server's text is a floor: the browser adds to it only what
  // is not in it, and takes out of it only a sheet it has since seen change (a hot update).
  const floor = useRef(null);   // null: not looked yet; false: no server text to keep; else { text, layer, seen, has }
  useIsoLayoutEffect(() => {
    const el = tag.current;
    if (css == null || !el) return;
    if (floor.current === null) floor.current = born.hydrated && el.textContent && el.textContent !== css ? { text: el.textContent, layer: mine.layer, seen: new Map(), has: new Map() } : false;
    let f = floor.current;
    if (f && f.layer !== mine.layer) f = floor.current = false;   // the layer changed: the server's wrapper no longer holds
    let want = css;
    if (f) {
      for (const [id, was] of f.seen) if (sheet.byId.get(id) !== was && f.text.includes(was)) { f.text = f.text.replace(was, () => ""); f.has.delete(was); }
      f.seen = sheet.byId;
      const extra = [];
      for (const one of sheet.byId.values()) {
        if (!f.has.has(one)) f.has.set(one, f.text.includes(one));
        if (!f.has.get(one)) extra.push(one);
      }
      want = extra.length ? f.text + "\n" + layered(extra.join("\n"), mine.layer) : f.text;
    }
    if (el.textContent !== want) el.textContent = want;
  }, [css]);
  return (
    <LocaleContext.Provider value={loc}>
      <SheetContext.Provider value={above ?? mine}>
      <CalmContext.Provider value={reduce}>
      <DirContext.Provider value={ownDir === undefined && dir != null ? null : ownDir ?? dirAbove}>
      <PhraseContext.Provider value={phrases}>
      <LinkContext.Provider value={link ?? linkAbove}>
        <Tag data-ts-mode={mode} dir={dir ?? bookDir} lang={lang} style={{ ...themeVars(preset, mode), ...(BUTTON_RADIUS[buttonShape] ? { "--ts-radius-button": BUTTON_RADIUS[buttonShape] } : null), color: "var(--ts-ink)", fontFamily: "var(--ts-font)", ...(page ? PAGE : null), ...style }} {...rest}>
          {/* `hidden` keeps sibling selectors that skip hidden elements (spacing utilities) from counting it */}
          {sheet && <style ref={tag} hidden data-ts-sheet={sheet.byId.size} data-ts-cascade={mine.layer || undefined} dangerouslySetInnerHTML={{ __html: css }} suppressHydrationWarning />}
          <Fragment key={life}>{children}</Fragment>
        </Tag>
      </LinkContext.Provider>
      </PhraseContext.Provider>
      </DirContext.Provider>
      </CalmContext.Provider>
      </SheetContext.Provider>
    </LocaleContext.Provider>
  );
}

// The kit's CSS inside `@layer name { … }` when a Theme asked for a layer; as it is otherwise.
const layered = (css, layer) => (layer ? `@layer ${layer}{\n${css}\n}` : css);

/** A state attribute's value: present with no value while on, absent while off (`data-disabled={flag(disabled)}`). */
export const flag = (on) => (on ? "" : undefined);
/** The keys of a list item that start with `data-` or `aria-`, to spread onto that item's element, so an app can
 *  put its own test id or attribute on one item: `<li {...itemAttrs(item)}>`. Spread it before the component's own
 *  attributes, so the component's still win. */
export function itemAttrs(item) {
  if (!item || typeof item !== "object") return null;
  let out = null;
  for (const k in item) if (k.startsWith("data-") || k.startsWith("aria-")) (out ??= {})[k] = item[k];
  return out;
}

// Shared utilities every component may rely on (screen-reader-only text).
const BASE_CSS = ".ts-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}";
registerStyles("ts-base", BASE_CSS);

// A layout effect in the browser and a plain effect on the server, where a layout effect cannot run and React 18
// warns about it on every render. Components measure and position with this, never with useLayoutEffect directly.
export const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Two places where React 18 and React 19 want different things; the kit runs on both.
const REACT_19 = parseInt(reactVersion, 10) >= 19;
/** `inert` for a JSX element, spread as {...inertAttr(on)}. React 19 knows the attribute as a boolean and reads an
 *  empty string as false; React 18 does not know it and needs the string. */
export const inertAttr = (on) => (on ? { inert: REACT_19 ? true : "" } : null);
/** The ref a caller put on an element that a component clones (a trigger, a tooltip's child). React 19 keeps it in
 *  props and warns when element.ref is read; React 18 keeps it on the element and warns when props.ref is read. */
export const refOf = (el) => (isValidElement(el) ? (REACT_19 ? el.props.ref : el.ref) ?? null : null);
/** An element written in a server component can reach a client component as a lazy value, the element one read
 *  away: Next.js sends it so in development. `isValidElement` says no to such a value and `cloneElement` cannot
 *  take it, so a component that inspects or clones an element it was given calls this on it first, while it
 *  renders. Anything else comes back as it was. (`use` is read by a built name so that a bundler on React 18, which
 *  has no such export, does not stop at it; without it the value comes back as it was.) */
const readNow = ReactAll[" use ".trim()];
export const elementOf = (node) => (node && typeof node === "object" && node.$$typeof === Symbol.for("react.lazy") && typeof node._payload?.then === "function" && typeof readNow === "function" ? readNow(node._payload) : node);

// Puts one stylesheet in <head>, unless the Theme above has written the same text already. The kit's sheets go at
// the start of <head>, in the order they arrive, so an app's own stylesheets come after them and a single class of
// the app's wins over the kit's where both are one class strong. Not promised: a framework may put its own sheets
// anywhere; the promise is the layer (see Theme).
function inject(id, css, sheet) {
  let el = document.head.querySelector(`style[data-tweensmith="${id}"]`);
  const text = layered(css, sheet?.layer);
  if (!el) {
    if (sheet?.current?.get(id) === css) return;
    if (document.querySelector(`style[data-href~="${id}"]`)) return;   // the server sent it with the component (serverTag below)
    el = document.createElement("style");
    el.dataset.tweensmith = id;
    const kit = document.head.querySelectorAll("style[data-tweensmith]");
    if (kit.length) kit[kit.length - 1].after(el);
    else document.head.prepend(el);
  }
  if (el.textContent !== text) el.textContent = text;
}

// The CSS as an element, for a server whose <Theme> wrote its sheet before this component was loaded. That is the
// Next.js App Router: it loads a client component when it first renders one, which is after the <Theme> above it
// has gone out. React 19 lifts the element into <head>, sends each id once, and holds content that streams in late
// until its styles are there. React 18 cannot do that, so there the Theme's sheet is all a server sends.
const ON_SERVER = typeof document === "undefined";
const serverTag = (id, css, sheet) => (sheet?.current?.get(id) === css ? null : <style key={id} href={id} precedence="ts">{layered(css, sheet?.layer)}</style>);

// A component calls this with the id and CSS it registered, and renders what comes back beside its own markup:
//   const sheetTag = useStyles("ts-button", CSS);   ...   return <>{sheetTag}<button className="ts-btn" /></>;
// In the browser that is nothing: inside a <Theme> that has the CSS the call does nothing more, and with no Theme
// above, or for a component that was loaded after the Theme rendered, it adds the CSS to <head>.
export function useStyles(id, css) {
  const sheet = useContext(SheetContext);
  useInsertionEffect(() => {
    if (typeof document === "undefined") return;
    inject("ts-base", BASE_CSS, sheet);
    inject(id, css, sheet);
  }, [id, css, sheet]);
  if (!ON_SERVER || !REACT_19) return null;
  const base = serverTag("ts-base", BASE_CSS, sheet), own = serverTag(id, css, sheet);
  return base || own ? [base, own] : null;
}
