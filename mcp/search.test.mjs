// node mcp/search.test.mjs — every query must rank the expected component first.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { search, MAX_QUERY } from "./search.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// web and native components, the same set the MCP server searches
const components = ["components", "native/components"].map((d) => join(ROOT, d)).filter(existsSync)
  .flatMap((dir) => readdirSync(dir).filter((d) => !d.startsWith("_") && existsSync(join(dir, d, "meta.json"))).map((d) => JSON.parse(readFileSync(join(dir, d, "meta.json"), "utf8"))));

const CASES = [
  ["dashboard section switcher", "liquid-tabs"],
  ["tabs for the settings page", "tabs"],
  ["segmented control", "segmented-control"],
  ["submit button that shows it is saving", "button"],
  ["red delete button", "button"],
  ["main call to action", "button"],
  ["text editor toolbar", "icon-toolbar"],
  ["icon buttons with tooltips", "icon-toolbar"],
  ["copy the install command", "copy-button"],
  ["copy api key to clipboard", "copy-button"],
  ["email input with validation", "text-field"],
  ["sign up form field with a floating label", "text-field"],
  ["multi-line text box for a bio that grows as you type", "textarea"],
  ["textarea with a character count", "textarea"],
  ["enter the 6 digit code we texted you", "otp-input"],
  ["two factor auth code", "otp-input"],
  ["password strength indicator", "password-field"],
  ["show or hide the password", "password-field"],
  ["toggle notifications on and off", "switch"],
  ["settings toggle", "switch"],
  ["pick one option shown as cards", "choice-cards"],
  ["select several interests during onboarding", "choice-cards"],
  ["choose how many guests", "stepper"],
  ["quantity picker with plus and minus", "stepper"],
  ["five star review", "rating"],
  ["rate this product", "rating"],
  ["filter by price range", "range-slider"],
  ["min and max slider", "range-slider"],
  ["let users add skills as chips", "tag-input"],
  ["enter keywords with autocomplete", "tag-input"],
  ["pick check in and check out dates for a hotel", "date-picker"],
  ["choose a date for the appointment", "date-picker"],
  ["show a snackbar after saving", "toast-stack"],
  ["toast notification with undo", "toast-stack"],
  ["warning banner at the top of the page", "alert-banner"],
  ["inline error message about a failed payment", "alert-banner"],
  ["upload progress bar", "progress"],
  ["circular progress percentage", "progress"],
  ["shimmer placeholder while the card loads", "skeleton"],
  ["skeleton screen", "skeleton"],
  ["no results found screen", "empty-state"],
  ["first run with no projects", "empty-state"],
  ["unread notification count on the bell", "badge-counter"],
  ["badge with 99+", "badge-counter"],
  ["typing indicator dots", "loader"],
  ["loading spinner", "loader"],
  ["open a dialog to invite people", "modal"],
  ["modal popup", "modal"],
  ["slide out cart panel", "drawer"],
  ["bottom sheet", "drawer", "web"],
  ["more options menu with submenus", "dropdown-menu"],
  ["kebab menu", "dropdown-menu"],
  ["profile card popover", "popover"],
  ["anchored popup with an arrow", "popover"],
  ["show the folder path the user is in", "breadcrumbs"],
  ["breadcrumb trail", "breadcrumbs"],
  ["page numbers under a table", "pagination"],
  ["next and previous page buttons for search results", "pagination"],
  ["animated number counter with rolling odometer digits", "number-ticker"],
  ["live fundraising total that ticks up with count up animation", "number-ticker"],
  // Phase 4 batch 10: tables, boards and lists
  ["avatar stack with +N overflow", "avatar-group"],
  ["show who is viewing this document", "avatar-group"],
  ["faq accordion with search", "accordion"],
  ["collapsible help centre questions", "accordion"],


  // batch 23: the everyday primitives
  ["agree to terms checkbox", "checkbox"],
  ["select all checkbox", "checkbox"],
  ["indeterminate checkbox", "checkbox"],
  ["tick boxes in a form", "checkbox"],
  ["radio group", "radio-group"],
  ["single choice with descriptions", "radio-group"],
  ["radio buttons", "radio-group"],
  ["list board calendar view switcher", "segmented-control"],
  ["day week month switcher", "segmented-control"],
  ["toggle button group", "segmented-control"],
  ["user avatar with initials", "avatar"],
  ["profile picture with online status", "avatar"],
  ["comment author avatar", "avatar"],
  ["country dropdown", "select"],
  ["choose a role from a dropdown", "select"],
  ["time zone picker", "select"],
  ["multi select dropdown", "select"],
  ["tooltip", "tooltip"],
  ["show keyboard shortcut on hover", "tooltip"],
  ["hover hint", "tooltip"],
  ["show full text of truncated label on hover", "tooltip"],
  // Batch 26: six everyday Core components
  ["tabbed panel", "tabs"],
  ["vertical tabs", "tabs"],
  ["tabs with an underline indicator", "tabs"],
  ["details and reviews tabs on a product page", "tabs"],
  ["status badge on a table row", "badge"],
  ["order status pill", "badge"],
  ["removable filter tags", "badge"],
  ["paid pending shipped status", "badge"],
  ["or divider between sign in buttons", "separator"],
  ["vertical divider in a toolbar", "separator"],
  ["divider line between sections", "separator"],
  ["horizontal rule", "separator"],
  ["clickable card that links to a page", "card"],
  ["card with a header body and footer", "card"],
  ["order summary panel", "card"],
  ["settings panel card with sections", "card"],
  ["form error summary", "field"],
  ["label for a custom input", "field"],
  ["group form fields with a legend", "field"],
  ["list of form errors at the top", "field"],
  ["searchable dropdown", "combobox"],
  ["autocomplete input", "combobox"],
  ["pick an assignee by typing", "combobox"],
  ["type to filter a long list", "combobox"],
  // Carousel
  ["swipeable carousel with dots and arrows", "carousel"],
  ["what's new release cards slider with a peek", "carousel"],
  ["looping carousel without duplicate slides", "carousel"],
  // Button Group
  ["button group", "button-group"],
  ["actions that collapse into a more menu when there is no room", "button-group"],
  ["save and save and close buttons joined together", "button-group"],
  // Section Nav
  ["anchor links sidebar for the sections of a long page", "section-nav"],
  ["scroll spy nav for a settings page", "section-nav"],
  ["on this page links that follow scrolling", "section-nav"],
  // Kbd
  ["keyboard shortcut in text", "kbd"],
  ["show hotkey for mac and windows", "kbd"],
  ["kbd keycap label", "kbd"],
  // Page Header
  ["page title with actions that collapses on scroll", "page-header"],
  ["sticky page header with breadcrumbs and tabs", "page-header"],
  ["large title that shrinks into a compact bar", "page-header"],
  // List
  ["list of people with avatars where some rows have a toggle", "list"],
  ["order summary with amounts on the right and a total line", "list"],
  ["clickable list rows with title subtitle and time", "list"],
  // Text
  ["headings and paragraphs on the type scale", "text"],
  ["typography for a page title and body copy", "text"],
  ["muted caption under a figure", "text"],
  ["truncate a long title to two lines", "text"],
  ["subheading under a title", "text"],
  ["section heading and a paragraph of body text", "text"],
  // Mode Switch
  ["light and dark mode switch", "mode-switch"],
  ["dark mode toggle in the navbar", "mode-switch"],
  ["theme toggle with a system option", "mode-switch"],
  ["sun and moon button to change the colour scheme", "mode-switch"],
  // Swatch
  ["colour swatch with its hex value", "swatch"],
  ["show our brand colours as chips", "swatch"],
  ["click a colour to copy its hex", "swatch"],
  ["colour dot beside a label in a legend", "swatch"],
  ["a colour key beside each name", "swatch"],
  // Swatch Group
  ["choose a label colour from a few presets", "swatch-group"],
  ["colour radio buttons for a tag", "swatch-group"],
  ["pick an accent colour from a short list of swatches", "swatch-group"],
  ["colour selector for a product's variants", "swatch-group"],
  ["colour dots to pick one from", "swatch-group"],
  // Hex Field
  ["hex colour input field", "hex-field"],
  ["type a brand colour as a hex code", "hex-field"],
  ["text field that checks the text is a colour", "hex-field"],
  // Slider
  ["volume slider", "slider"],
  ["brightness or opacity slider", "slider"],
  ["slider with one thumb for a single value", "slider"],
  // Date Field
  ["date of birth input", "date-field"],
  ["due date input", "date-field"],
  ["date field with a calendar button", "date-field"],
];
const NONE = ["database migration tool", "an the of for", "kubernetes cluster autoscaling"];
// queries that must be answered whatever they find: names every plain object inherits, and a query far
// too long to be a real one (it is read to MAX_QUERY characters, so the answer cannot grow with it)
const HOLDS = ["a form constructor", "toString valueOf hasOwnProperty", "__proto__ prototype constructor", "button ".repeat(150000)];

let fail = 0;
// a third element scopes the search to a platform, as Claude does when it knows the app's stack
for (const [q, want, platform] of CASES) {
  const r = search(platform ? components.filter((c) => c.platform === platform || c.platform === "both") : components, q);
  const top = r[0]?.m.slug ?? "(none)";
  const ok = top === want;
  if (!ok) fail++;
  console.log(`${ok ? "✓" : "✗"} ${q.padEnd(52)} → ${top}${ok ? "" : `  (want ${want}; ${r.slice(0, 3).map((x) => x.m.slug + ":" + x.score).join(", ")})`}`);
}
for (const q of NONE) {
  const r = search(components, q);
  const ok = r.length === 0;
  if (!ok) fail++;
  console.log(`${ok ? "✓" : "✗"} ${q.padEnd(52)} → ${ok ? "no match" : r.map((x) => x.m.slug).join(", ")}`);
}
for (const q of HOLDS) {
  let ok = false, said = "";
  try {
    const t0 = Date.now(), r = search(components, q), most = Math.max(0, ...r.map((x) => x.why.length));
    // no result names more matches than a query of MAX_QUERY characters has words
    ok = Array.isArray(r) && most <= MAX_QUERY / 2 && Date.now() - t0 < 2000;
    said = `${r.length} results, ${most} matches at most`;
  } catch (e) { said = "threw: " + e.message; }
  if (!ok) fail++;
  console.log(`${ok ? "✓" : "✗"} ${(q.length > 48 ? q.slice(0, 30) + `… (${q.length} characters)` : q).padEnd(52)} → ${said}`);
}
console.log(`\n${CASES.length + NONE.length + HOLDS.length - fail}/${CASES.length + NONE.length + HOLDS.length} passed`);
process.exit(fail ? 1 : 0);
