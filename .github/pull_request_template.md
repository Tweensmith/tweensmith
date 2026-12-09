<!-- A new component or a new prop needs an approved proposal issue first. Link it here. -->

## What this changes

<!-- One or two sentences. Link the issue: Fixes #123 / Proposal #123 -->

## Checklist

- [ ] `npm run check` passes on my machine
- [ ] Motion is specified (spring values from `tokens.json`; new motion described in `meta.json`)
- [ ] Reduced motion is handled (`useReducedMotion()` from `components/_shared/theme.jsx`)
- [ ] No new dependency, or the issue where it was agreed is linked
- [ ] No import of a component that is not in this repository
- [ ] Each changed component has a line in `history/<slug>.json`
- [ ] Props changed: I ran `npm run types` and `npm run registry` and committed the result
- [ ] Changed `guidelines.md` or the words in a `meta.json`: I wrote them as instructions to coding agents, which read them through the MCP server and act on them
- [ ] Every commit is signed off (`git commit -s`)
- [ ] Written with a coding agent: I have read the whole diff and answer for it

## How I checked it

<!-- Browsers, keyboard, screen reader, phone width: whatever applies. -->
