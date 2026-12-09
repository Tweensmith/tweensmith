# Tweensmith runtime

The code every Tweensmith component shares: `Theme` and the `--ts-*` variables, the style registry that lets a
server-rendered page arrive styled, the hooks (`useReducedMotion`, `useLocale`, `useIsoLayoutEffect`), the
media queries and the icon set.

Components are added to your project as source files from the registry; they import this package, so a fix
to shared code reaches you with an update instead of a copy you have to edit.

```jsx
import { Theme } from "@tweensmith/runtime";

export default function App({ children }) {
  return (
    <Theme preset="tweensmith" mode="dark">
      {children}
    </Theme>
  );
}
```

One `Theme` around the app sets the variables, carries the components' CSS and sets the locale numbers and
dates are written in (`locale`, default `en-US`). Presets: `tweensmith` (the default), `porcelain`, `petrol`,
`indigo`, `ember`, `forest` and `mono`, each in `light` and `dark`.

The package root exports `Theme`, its hooks, the presets (`THEMES`, `themeVars`), the icon set (`Icon`,
`ICON_NAMES`) and the media queries (`PHONE`, `TOUCH`, `useMedia`). The helpers the components use have their
own subpaths (`/overlay`, `/menu`, `/field`, `/chart` and others); they follow the components and may change
between minor versions.

Peer dependencies: `react` and `react-dom` 18 or later, and `motion` 11 or later.

Built from `components/_shared/` by `node scripts/build-runtime.mjs`. MIT licence.
