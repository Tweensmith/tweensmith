# Contributing

Thanks for helping. This page takes two minutes to read.

## What you can send

| Kind | How |
|---|---|
| Bug fixes, accessibility fixes, docs, typos | Open a pull request straight away |
| A new component or a new prop | Open a proposal issue first and wait for a yes. A component needs its spec, its motion, its states and a decision on whether it is free before any code is written |
| Questions and requests | GitHub Discussions, where requests can be voted on |

## Set up and check

```bash
npm install
npm run check          # the checker: meta.json, defaults, theming, focus, server rendering
npm run level          # the level rules a script can see
npm run test:search    # the MCP search eval
```

Run the checker before you push. Every pull request runs the checker, the level script, the search eval and
the server-render and hydration tests; a red run is not reviewed until it is green.

## The rules a change has to meet

- Motion is specified: spring values come from `tokens.json`, and new motion is described in `meta.json`.
- Reduced motion is handled: read `useReducedMotion()` from `components/_shared/theme.jsx`.
- No new dependency without asking in the issue first. Free components may depend on React, Motion and the
  packages already in `package.json` only.
- A free component never imports a component that is not in this repository.
- Defaults in the source equal the defaults in `meta.json` (the checker enforces it).
- A change to a component adds a line to its history in `history/<slug>.json` (see `history/README.md`).
- If you change a component's props, run `npm run types` and `npm run registry` and commit what they write.
- `guidelines.md` and the words in a `meta.json` (description, usage, intents and the like) are what the MCP
  server tells people's coding agents, and agents act on them. A change to that text is reviewed as a change to
  what agents are told to do, not as wording.

## Contribute with your agent

Pull requests written with a coding agent are welcome. Point your agent at `guidelines.md` and the component's
`meta.json`, and have it run `npm run check` before it opens the pull request. The checker holds an agent's
change to the same rules as anyone's. You open the pull request, so you answer for it: read the diff first.

## Sign your commits

Each commit needs a sign-off line, which says you wrote the change or have the right to send it under this
project's licence ([Developer Certificate of Origin](https://developercertificate.org)):

```bash
git commit -s -m "Fix the focus ring on Tabs"
```

That adds `Signed-off-by: Your Name <you@example.com>`, matching your commit's author. To sign commits already
on a branch: `git rebase --signoff main`. A check on every pull request looks for the line.

## Who decides

The maintainer has the final word on what is merged and on whether a component is free. Replies can take a few
days. Contributors are named in the release notes.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as
[SECURITY.md](SECURITY.md) describes, not in an issue.
