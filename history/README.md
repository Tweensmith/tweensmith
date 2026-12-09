# Component history

One file per component, `history/<slug>.json`: the version it arrived in and every change since. The
component's docs page, the MCP server and the changelog read it.

```json
{
  "slug": "tabs",
  "since": "0.1.0",
  "changes": [
    { "version": "0.2.0", "date": "2026-12-01", "kind": "fixed", "summary": "The indicator no longer overshoots when the list scrolls." },
    { "version": "0.1.0", "date": "2026-11-22", "kind": "added", "summary": "First version of Tabs." }
  ]
}
```

- `since`: the version the component first shipped in; it equals the version of the oldest entry.
- `changes`: newest first. Each entry has a `version`, a `date` (YYYY-MM-DD), a `kind` and a one-sentence
  `summary` written for someone who uses the component.
- `kind` is one of `added`, `changed`, `fixed`, `deprecated`, `removed`, `accessibility`, `motion`. A changed
  spring or duration is `motion`: no code breaks, but the component feels different. A changed default counts
  as a breaking change and says so in its summary.
- `scope` is optional and has one value, `"kit"`: the change was made in one sweep across the whole kit (every
  font size rounded to a whole pixel, say) or across a family of components that share a file (every field, every
  chart's tooltip), not to this component alone. The entry stays in each component's
  history; a list of what changed lately can leave such entries out so one sweep does not make every component
  look new. Leave it out for a change to the one component.
- Versions follow semantic versioning, one version for the whole library.

Every pull request that changes a component adds an entry; the checks fail without one. The first entries were
created by `node scripts/gen-history.mjs` from each component's `added` date (or the day its files were first
committed); `node scripts/gen-history.mjs --check` validates every file.
