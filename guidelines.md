# Tweensmith — rules for the AI

You are building with the Tweensmith component library. Follow these before writing any UI.

## 1. Library first
- Call `search_components` with what the screen needs ("pick a plan", "browse a collection").
- Every answer names a component's `tier`: `free` (the free Core) or `pro`. Pass `tier: "free"` to `search_components` or `list_components` when the project uses the free Core only.
- If a component fits, call `get_component` and use its real source. Do not rewrite it from memory.
- Only write new UI when nothing fits, and then build it from `get_design_tokens` (springs, radii, type scale), not defaults.

## 2. Theme everything
- Wrap the app in `<Theme preset mode>` (from `components/_shared/theme`). Pick the preset that fits the brand; offer light and dark.
- A Theme sets its variables on its own element and paints nothing, so around a section the page's own background
  shows. For a whole page add `page`: `<Theme page>` paints the theme's background and is at least as tall as the
  screen. Give `body` `margin: 0`, or render the Theme as the body in a framework layout
  (`<Theme as="body" page>`). Without it an empty page stays the browser's white behind a dark theme.
- Use one `<Theme>` around the whole app. It writes the stylesheet of every component the app imports as its first
  child, so a server-rendered page arrives styled and nothing is added to `<head>` afterwards. A component outside
  any Theme still works: it adds its own CSS to `<head>` when it mounts, in the browser only.
- React 18 and React 19 both work. Every component file starts with `"use client"`, so in a framework with server
  components (the Next.js App Router) a server component imports a component and renders it, with no wrapper file.
  Keep the directive when you copy or edit a component. There, on React 19, a component also sends its own CSS
  with the server's HTML when the Theme went out before the component was loaded, content that streams in late
  included.
- New UI that needs real CSS (`:hover`, `:focus-visible`, media queries) follows the components: `"use client"`
  first, a top-level constant, `registerStyles("ts-mine", CSS)` right after it, and in the component
  `const sheetTag = useStyles("ts-mine", CSS)` with `{sheetTag}` rendered beside the markup
  (`return <>{sheetTag}<div className="ts-mine" /></>`). Without the registration, or with the result dropped, a
  server's HTML can arrive without that CSS. Never `useLayoutEffect` directly (`useIsoLayoutEffect` from the same
  file), and never a `<style>` with text children.
- Ask whether the reader wants reduced motion with `useReducedMotion()` from `_shared/theme.jsx`, not the motion
  library's hook. A server cannot know the answer and renders full motion; this hook says the same while the page
  hydrates, and the Theme then builds the content once more for a reader who asked for less. A server-rendered
  component with no Theme above it cannot do that and can be left in its starting pose for such a reader.
- One button shape per surface, never a mix. Buttons take the preset's corner size by default. To round them fully,
  put `buttonShape="pill"` on `<Theme>`: every Button follows, including the ones Modal, Card, CTA Band, Pricing
  Table and the other components draw, and Split Button with it. `shape="pill"` on a single Button is for the one
  round button on a surface that is otherwise not.
- Primitives and composites read only `--ts-*` variables. When you write new UI, use the same variables
  (`var(--ts-accent)`, `var(--ts-surface)`, `var(--ts-radius-md)`...) so it matches the library. No raw hex values.
- No colour of your own, in any notation. A shadow, a scrim or anything that darkens is mixed from `var(--ts-black)`;
  a highlight, or ink over a photo or a swatch, from `var(--ts-white)`
  (`color-mix(in srgb,var(--ts-black) 40%,transparent)`). They are pure black and white unless a preset tints them.
  `black` and `white` inside a mask are alpha, not colour, and stay as they are.
- Hero components carry their own stage colours. Inside a themed page, give them a full-bleed section of their own.
- Type is the Apple system face, through `var(--ts-font)` and `var(--ts-font-mono)`: San Francisco on Apple devices, the
  platform's own UI font elsewhere. Never name a font family in a component, and load no web fonts. Hierarchy comes
  from size, weight and tracking; put `font-variant-numeric: tabular-nums` on every number that changes.
- For whole screens, check `get_recipe` first. A recipe's `theme` is the look it was drawn in, not a requirement: when the
  app already has a preset and mode, use those, and otherwise use the recipe's. Component examples show
  `tweensmith`, the neutral default. A recipe lists its `tier` and the Pro components it needs
  (`proComponents`); on the free Core, build those sections from free components or leave them out, and say so.
- `get_component` sends the source and every shared file. To read props, data shapes and the example without
  the source, pass `detail: "reference"`; after the first component, pass `shared: false` so the shared files are
  not sent again. `list_components` with `brief: true` is the short list to choose from.
- Numbers and dates are formatted in one locale, set with `<Theme locale="de-DE">` ("en-US" when none is set), so the
  server and the browser write the same text. In a component, every `Intl.*`, `toLocale…`, `localeCompare` and `fmt`
  call takes the value of `useLocale()` from `_shared/theme.jsx` (`useLocale(locale)` when the component has its own
  `locale` prop, which then wins). Never leave the locale out or pass `undefined`: that is the machine's locale.

## 3. Tune, don't fork
- Customise through props, inside the min/max ranges in the schema. The ranges are the tested envelope.
- Prefer a named preset over hand-picking values when one matches the brief.
- Keep every component's interaction intact (drag, hover, keyboard). Removing it to "simplify" is a regression.

## 4. One hero per viewport
- Holo Card, Helix Carousel and Fan Deck are hero objects. One per screen, centred, with room to breathe (min 560px tall stage).
- Lens Grid, Liquid Tabs and Odometer Pricing can sit inside normal layouts.

## 5. Surfaces
- Each section gets one stage colour and one accent (see `tokens.color.stages`). Never two accents on one surface.
- Glass only over moving colour (orbs, artwork, video). Over a flat colour it reads as grey.
- Mono uppercase (10–11px, 0.14em tracking) for labels, indices and metadata only. Never for body copy.

## 6. Motion
- Springs for anything the pointer touches, eases for opacity and colour.
- Entrances: one per section, staggered at 0.06s, using the `entrance` spring.
- Wrap the app in `<MotionConfig reducedMotion="user">`.
- Never put a `layoutId` element inside a subtree that `AnimatePresence` removes: the exit never finishes and an invisible layer keeps blocking clicks. Use a measured highlight (animate `y` / `height`) instead.
- For swipe-to-dismiss, own `x` as a motion value: animate it out yourself, then remove the item. Don't combine `dragSnapToOrigin` with an exit that animates `x`.
- Throw-to-close gestures should measure their own release velocity from recent position samples; Motion's `info.velocity` can read near zero. Call `.stop()` on a motion value before a gesture or `.set()` takes over from a running spring.
- Overlays: build on `_shared/overlay.jsx` (focus trap and return, dismiss, scroll lock, `useFloating`) and `_shared/menu.jsx` rather than re-implementing positioning or keyboard handling.
- Scroll-driven components take a scroll container (`useScroll({ container })`) and scrub from scroll position rather than toggling at a threshold. In the gallery they sit inside `_shared/page.jsx`'s `PageFrame`.
- `AnimatePresence mode="popLayout"` keeps exiting elements in the DOM, so `querySelector` can find the leaving copy. Reach the live element through a callback ref that ignores `null`.
- Style a component's parts by class. A bare descendant selector such as `.card span` also hits classed spans inside it (an icon tile, an avatar) and overrides their colour and size.

## 6½. Native (React Native / Expo)
- In an Expo or React Native app, search with `platform: "native"` and use the native components; never hand a web component to an RN app. Install line: `npx expo install react-native-reanimated react-native-worklets react-native-gesture-handler react-native-safe-area-context react-native-svg expo-haptics`.
- Wrap the app once in `GestureHandlerRootView`, `SafeAreaProvider` and `<NativeTheme preset mode>`; components read colours, radii and fonts from `useTheme()`. Never hard-code a UI colour; artwork and map content may use fixed palettes.
- Motion runs on the UI thread: Reanimated shared values and worklets only, no `Animated` from react-native, no timers driving animation. Gestures drive progress directly (springs carry the release velocity), rather than triggering canned timelines.
- Read `useReducedMotion()` and calm motion under it: no tilt, parallax or bounce, short fades instead.
- Every pressable or gesture surface gets a role and a label; anything you can only do by gesture also gets an accessibility action or a button. Respect safe areas with `useSafeAreaInsets()`.
- Haptics go through `_shared/haptics` (`tap`, `select`, `soft`, `heavy`, `success`, `warning`, `error`): a select tick when a gesture crosses a threshold, success or error when an outcome lands. Don't buzz on every frame.
- If a pan and child Pressables share an area, ignore presses for ~250 ms after the pan ends: react-native-web never cancels the press, so the tab or row you started on would fire its own tap.

## 6¾. Data display (charts, stats)
- Build on `_shared/chart.jsx`: `ChartFrame` (card + Chart/Table switch), `Legend`, `Tooltip`/`TipRow`, `Segmented`, `scaleLinear`, `niceTicks`, `fmt`. Colours come from `--ts-series-1..8` (identity, fixed order, never cycled; a 9th series folds into "Other"), `--ts-seq-1..7` (magnitude, step 1 = near zero), `--ts-div-neg/mid/pos` (polarity) and the status colours (always with an icon and label).
- Colour follows the entity, never its rank: hiding or filtering a series never repaints the others. One y-axis, never two.
- Marks: bars ≤ 24px with a 4px rounded data end, 2px lines, dots ≥ 8px with a 2px surface ring, a 2px surface gap between touching marks, area fills as ~10–16% washes, hairline `--ts-grid` gridlines.
- Text never wears a series colour; a key beside it carries identity. A legend for two or more series, none for one. Label selectively.
- Hover by default (crosshair with one tooltip for every series on lines and areas; the mark is the target on bars and cells), the same on keyboard focus, and every value also in the table view. Aqua, yellow and magenta sit under 3:1 on white, which is why labels and the table view are mandatory.
- Motion explains the data: values morph between datasets (matched point counts, springs), never re-mount.
- `motion.path` can drop `fill` updates when the value is a `var()` or `color-mix()` string; put the fill on a parent `<g>` with a CSS transition.

## 6⅞. Mobile web (390px phone)
- Check every web component in the gallery's **Mobile** viewport. It is a real 390px iframe, so media queries, `vw/dvh` and `position: fixed` behave as on a phone.
- Adapt with `useMedia(PHONE)` or `useMedia(TOUCH)` from `_shared/media.js` (shipped in the `files` of any `get_component` result whose component imports it, for example `plan-comparison` or `accordion`), which hold the same queries as CSS `@media (max-width:640px)` and `(max-width:640px),(pointer:coarse)`. A component that already measures its width can keep using `useWidth`.
- No horizontal page scroll and nothing cut off by the screen edge. The one exception is a deliberate rail with scroll-snap and an edge fade. Decorative compositions re-compose to fit 362px; they never just crop.
- Touch targets ≥ 44px effective. A smaller visible control is fine if a transparent `::before`/`::after` with a negative inset extends its hit area. Keep ≥ 8px between neighbouring targets.
- Text ≥ 11px. Uppercase or mono eyebrows may be 10px; body copy is ≥ 13px.
- Overlays stay ≥ 8px inside the viewport. Sheets pad for `env(safe-area-inset-bottom)` and follow `visualViewport` when the keyboard opens. Anything that needs hover also works on tap or long-press.
- Re-compose, don't shrink. Drawers become bottom sheets, submenus drill in place, mega menus become accordions, sidebars go off-canvas, and legends move under the plot.
- Set `touch-action` so vertical page scroll still works over a drag surface.

## 7. Accessibility
- Every interactive element: keyboard reachable, visible `:focus-visible` ring (`--ts-focus`), correct role and label.
- Announce async results (the Button does this with an aria-live region). Touch targets at least 44px.

## 8. Never
- Unstyled type (one size and weight for everything), purple-to-blue gradients on white, emoji as icons, centred paragraphs wider than 600px,
  three identical feature cards with icons on top, stock "Lorem ipsum". Write real copy for the product in front of you.
