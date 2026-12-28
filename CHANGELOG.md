# Changelog

## 2.0.0: React + TypeScript refactor (behavior-preserving)

`legacy/index.html` (vanilla JS) is rebuilt with React + TypeScript + Vite and bundled back into one self-contained `dist/index.html`. Every legacy screenshot page (102 at 390×844) is pixel-identical, behavior tests are unchanged, and stored data and artifact-db sync are unchanged.

### Added

- `src/domain`: pure, unit-tested modules for 1RM, muscle mapping, standards and tiers, FFMI, insights, progress metrics, routines and more.
- `src/data`: an entity-based async `StorageAdapter` interface, the `Repository` (the only module touching persisted data), local and claude.ai db adapters, `SCHEMA_VERSION` (= 1) with add-only migrations, and export/import.
- **Export and import** (Settings; the one new feature): JSON export of the full dataset, and a validated import with a count preview, merge or replace (replace confirms) and an automatic export before writing.
- `src/theme/tokens.css`: every design token (colors, type, spacing, radii). The legacy rules in `app.css` use only tokens.
- Supabase readiness, documents only: `supabase/schema.sql` (draft schema with RLS) and `docs/supabase-migration.md`.
- Tests: 120 Playwright tests on dist (113 legacy characterization + 7 for export/import) and 131 Vitest tests. The unit tests include parity with the real legacy script and a lossless legacy round trip through migrate → export → import.
- Tooling: Vite + vite-plugin-singlefile, ESLint (readable names), Prettier, README.

### Differences from legacy, with reasons

None of these changes stored data or behavior.

1. **New export/import card** at the end of Settings. It is the one allowed feature. Legacy screenshots are compared with the card hidden, and the card has its own screenshot.
2. **`schemaVersion: 1` is added to `liftlog.v1`** on the next save. It is add-only, and legacy builds ignore it.
3. **DOM serialization details that don't render.** React sets inline styles through the CSSOM (`cursor: pointer;` instead of `cursor:pointer`) and doesn't preserve attribute order. SVG snapshots compare canonical markup.
4. **Document structure.** The nine legacy `<style>` blocks become one inlined stylesheet in `<head>`, with the same rules in the same order and literal values replaced by tokens of identical value. The exercise library is bundled into the script instead of `<script id="exdata">`. The app runs as a deferred module.
5. **Session-note textarea and select defaults** are set through React's `defaultValue` rather than child text or `selected` attributes. The display is identical.
6. **Plain JSX replaces a DOM move.** Legacy moved the `#daylog` node after `#pastbar` on past days; React renders it in that position instead (remounting it, which legacy's repaint did anyway).
7. **Dead code dropped.** The legacy `prefill()` function was never called.
8. **Bundle size.** It grows from about 189 kB to 434 kB (134 kB gzipped), because the React runtime is now bundled.

### Observed, not fixed

These are legacy behaviors noticed during the refactor. They are preserved exactly, as the refactor rules require.

1. **Remote deletions can come back.** Sync only adds or overwrites days from the remote snapshot. A day cleared on device A stays in device B's local copy, and B re-uploads it on its next first sync. (`Repository.connectRemote`; the Supabase plan fixes it with tombstones.)
2. **Height drifts when the profile is saved in lb.** The height field shows `Math.round(h / 2.54)` inches, and Save recomputes `h` from those rounded inches (178 cm becomes 177.8 cm). (`src/ui/rank/rank.tsx`)
3. **Header counters include planned and warmup-only days.** "Week streak" and "sessions all-time" count every key in `days`, including future-dated (planned) days. "Days this month" also counts warmup-only days. (`src/domain/calendar.ts`)
4. **A stale rest timer can linger in storage.** If the app loads with the rest-timer feature off and a running timer saved in `liftlog.rest`, the stored key stays until a timer is next stopped. (`src/ui/app/restTimer.ts`)
5. **Undo can restore into the wrong day.** "Undo" after removing a set restores it into whichever day is selected when Undo is tapped. (`src/ui/log/routine.tsx`)
6. **Overlapping chart tap targets.** The 1RM chart's 14 px tap circles overlap when sessions are close together; the later point wins.
7. **The exercise-page chart draws a frame late.** It renders on the next animation frame.
