# Changelog

## 2.0.0: TypeScript refactor (behavior-preserving)

The single-file vanilla-JS app (`legacy/index.html`) is rebuilt as TypeScript + lit-html and bundled back into one self-contained `dist/index.html`. There are no feature, UI or data-format changes. Screenshots of every tab (102 pages at 390×844) are pixel-identical to legacy, and stored data loads without loss.

### Added

- `src/domain`: pure, tested modules for 1RM, muscle mapping, standards, rank, FFMI, progress aggregates, insights, routines, calendar, heatmap, plates and status.
- `src/state/store.ts`: one gateway for all persisted reads and writes. Adapters live in `src/state/persistence` (localStorage, artifact db) and `src/platform` (runtime, downloads, wake lock, audio, viewport).
- `SCHEMA_VERSION` (= 1) with add-only migrations (`src/state/schema.ts`).
- Tests: 113 Playwright characterization tests that run against legacy and dist, and 102 Vitest tests. The unit tests include parity against the real legacy script, a threshold pair for each insight rule, the muscle-mapping audit list, a lossless legacy round trip and op-by-op sync parity.
- Tooling: Vite + vite-plugin-singlefile build, ESLint (readable-name rules), Prettier, README.

### Differences from legacy that could not be avoided, with reasons

None of these changes what the user sees, what is stored, or how the app behaves.

1. **`schemaVersion: 1` is added to `liftlog.v1`.** It is required by the refactor's versioning rule. It is add-only and written on the next normal save, never at load. Legacy builds ignore it, and nothing else in the stored data changes.
2. **DOM internals.** lit-html inserts comment markers (`<!--?lit$…-->`), and attributes it binds end up after static ones on the same element. Comments don't render and attribute order has no meaning. The SVG snapshot tests compare canonical markup (comments dropped, attributes sorted).
3. **Document structure.** Legacy's nine `<style>` blocks, partly scattered through `<body>`, become one inlined `<style>` in `<head>` with the same rules in the same order. The exercise library is bundled into the script instead of `<script id="exdata" type="application/json">`. The app script is an inline module (deferred), not a classic script at the end of `<body>`; both run after the document is parsed.
4. **Session-note textarea.** Its initial text is set through the `value` property instead of child text, because lit-html can't bind inside `<textarea>`. The display and the saved value are identical.
5. **Dead code dropped.** The legacy `prefill()` function was never called and was not ported.
6. **Vite's modulepreload polyfill is disabled.** It contained a `fetch` that a single-file build never uses, so the bundle has no network code apart from the artifact runtime.

### Observed, not fixed

These are legacy behaviors noticed during the refactor. They are preserved exactly, as the refactor rules require, and recorded here for a later decision.

1. **Remote deletions can come back.** Cloud sync only adds or overwrites days from the remote snapshot. A day cleared on device A stays in device B's local copy. On B's next launch, the first snapshot uploads it again as "only on this device". (legacy `index.html` ~L1328–1331; now `src/state/store.ts` `connectCloud`)
2. **Height drifts when the profile is saved in lb.** The height field shows `Math.round(h / 2.54)` inches, and Save recomputes `h` from those rounded inches. Saving the profile without touching height can change it (178 cm becomes 177.8 cm). (~L1204–1206; now `src/ui/tabs/rank.ts`)
3. **Header counters include planned and warmup-only days.** "Week streak" and "sessions all-time" count every key in `days`, including future-dated (planned) days. "Days this month" also counts days that only have warmup sets. (~L443–452; now `src/domain/calendar.ts`)
4. **A stale rest timer can linger in storage.** If the app loads with the rest-timer feature off and a running timer saved in `liftlog.rest`, the timer is dropped in memory but the stored key stays until a timer is next stopped. (~L612; now `src/ui/restTimer.ts`)
5. **Undo can restore into the wrong day.** "Undo" after removing a set restores it into whichever day is selected when Undo is tapped, not necessarily the day it was removed from. (~L699; now `src/ui/tabs/routine.ts`)
6. **Overlapping chart tap targets.** The 1RM chart's 14 px tap circles overlap when sessions are close together, so the later point wins the tap. (~L770)
7. **The exercise-page chart draws a frame late.** It renders on the next animation frame, so content read synchronously after opening the sheet has no chart yet. This only affected a test.
