<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme-header-dark.png">
  <img src=".github/assets/readme-header-light.png" width="800" alt="Tweensmith. A motion-first component library that your AI builds with.">
</picture>

# Tweensmith

A motion-first component library that your AI builds with, served over MCP.

Tweensmith is a motion-first component library for React. Its movement is written down as five named
springs, each component spells out its controls and the range each one takes, and an MCP server hands all of
it to your coding agent, so the agent picks the right part and uses it as designed.

This repository is the free part: the web components, the shared files they import, the design tokens and the
MCP server. The docs are at [https://tweensmith.com/docs](https://tweensmith.com/docs).

## Use a component in your app

Each component is source you own: one folder per component, and one shared folder they all import. Your project
needs React 18 or 19 and Motion:

    npm i motion react react-dom

A component that needs another package says so on its page in the docs. There are three ways to get the files.

**With your coding agent.** Connect the MCP server (below) and ask for a component by what it does.
`get_component` returns its source and every shared file it imports.

**From the registry.** Each component is an item at `https://tweensmith.com/r/<slug>.json`. An item installs into
`components/tweensmith/<slug>/` with its types, and imports the shared files from the runtime package,
`@tweensmith/runtime`, which it lists as a dependency.

**By hand.** Copy `components/<slug>/` and `components/_shared/` into your project, side by side, so the relative
imports keep working. Each folder carries its TypeScript declarations (`index.d.ts`, and one `.d.ts` beside each
shared file), so a TypeScript app type-checks without more setup.

Then wrap the app once in a Theme, with `page`:

```jsx
import { Theme } from "./components/_shared/theme";
import { Button } from "./components/button";

export default function App() {
  return (
    <Theme preset="tweensmith" mode="dark" page>
      <Button label="Save changes" />
    </Theme>
  );
}
```

`page` makes the Theme the page: it paints the page colour and fills the screen. Without it a light page keeps its
white background while the text turns light. In the Next.js App Router, put the Theme in the root layout as the
body: `<Theme as="body" page>`. The docs' Install page has both setups in full.

## Connect it to Claude Code
[![Tweensmith MCP server](https://glama.ai/mcp/servers/Tweensmith/tweensmith/badges/score.svg)](https://glama.ai/mcp/servers/Tweensmith/tweensmith)

    claude mcp add tweensmith -- npx -y @tweensmith/mcp@latest

The server runs on your machine, carries the components inside it and makes no network requests. From a clone, the
same server starts with `node mcp/server.mjs`.

Tools: `list_categories` (the structure: kinds, categories, subcategories), `list_components`, `search_components`
(filters: kind, category, subcategory, platform, tier),
`get_component` (source + every shared file it imports + schema + states + keys and screen-reader notes +
snippet; `detail: "reference"` leaves the source out, `shared: false` leaves the shared files out), `get_preview`,
`get_recipe`, `get_design_tokens` (includes every theme as CSS variables), `get_guidelines`.

## Add the skill

The skill is one file of rules your coding agent follows when it builds with these components. Either command
saves it into your project:

    npx skills add tweensmith/tweensmith
    gh skill install tweensmith/tweensmith tweensmith --agent claude-code

Run from Claude Code, the first finds the agent itself; the second names it. For another agent, pass its name:
`-a <agent>` or `--agent <agent>`. The docs' [skill page](https://tweensmith.com/docs/agents/skill) says what it asks of
the agent.

## Theming
One Theme around the app also carries the components' CSS, so server-rendered pages arrive styled; `locale` on it
sets how numbers and dates are written (default `en-US`).
The components run on React 18 and React 19. Each file starts with `"use client"`, so a server component in the
Next.js App Router imports and renders them directly.
Presets: tweensmith, porcelain, petrol, indigo, ember, forest, mono, each in light and dark. Components read only
`--ts-*` variables.

## Commands
    npm install
    npm run check          # the checker: meta.json, defaults, theming, focus, search coverage
    npm run test:search    # the MCP search eval
    npm run types          # TypeScript declarations from each meta.json
    npm run registry       # the registry index
    npm run mcp            # the MCP server, on stdin and stdout

## Layout
    components/<slug>/    one component: index.jsx, meta.json (its record) and index.d.ts
    components/_shared/   what the components share: Theme, theme presets, icons, field and overlay helpers
    categories.json       the structure: kinds, their categories, and subcategories
    tokens.json           type, radii, springs, glass, shadows
    guidelines.md         rules the AI follows
    types/                TypeScript declarations, generated
    registry/             the registry index, generated
    packages/runtime/     the runtime package the registry items import
    history/              each component's changes, by version
    previews/             screenshots served by get_preview
    mcp/                  MCP server, search, search eval
    tests/                the server-render and hydration tests
    scripts/              the checker and the generators

## Contributing
[CONTRIBUTING.md](CONTRIBUTING.md) says what you can send and the rules a change has to meet. Free components are
MIT licensed: see [LICENSE](LICENSE).
