# Lift log

A personal lifting log that runs as a single-file claude.ai artifact (added to the iPhone home screen).
This repository is a behavior-preserving TypeScript refactor of `legacy/index.html` (kept read-only for reference).
The build output, `dist/index.html`, is a single self-contained file. Publish it as the artifact.

## Quick start

```sh
npm install
npx playwright install chromium   # once, for e2e tests
npm run build                     # tsc + vite → dist/index.html
npm run check                     # typecheck, lint, format check, unit, build, e2e on dist
```

## Architecture

```
src/
  main.ts                 boot: render static shell, wire tabs, first paint, connect to the claude.ai runtime
  data/exercises.json     764-exercise library (compact keys m/q/x), copied verbatim from legacy
  domain/                 pure logic: no DOM, no globals, `now` passed in
    oneRm.ts              Epley e1RM with RIR (reps + min(RIR, 4))
    muscles.ts            library + mapping to 20 muscle groups (primary = 1 set, helper = 0.5)
    standards.ts          strength standards: ratio × bodyweight^0.67, height factor capped at ±8%
    rank.ts               18-step tiers, confidence labels, overall rank, rank over time
    ffmi.ts               FFMI with the 6.3 height normalisation, mass bands
    progress.ts           Progress-tab aggregates (sessions, movers, effort, balance, report, PRs …)
    insights/             multi-week insights: context.ts builds weekly data, rules.ts lists the rules in order
    calendar.ts session.ts routines.ts heatmap.ts plates.ts status.ts sets.ts dates.ts format.ts types.ts
  state/
    store.ts              the only owner of persisted state; every read/write goes through it
    schema.ts             SCHEMA_VERSION + add-only migrations
    features.ts           feature flags (names, defaults, dependencies)
    persistence/local.ts  localStorage adapter (keys liftlog.v1/.sess/.rest/.clip)
    persistence/claudeDb.ts  artifact runtime db adapter: doc payloads, snapshot parsing, ordered writes
  platform/               browser/runtime adapters: runtime.ts (claude.use), downloads, wakeLock, audio, viewport fit
  ui/
    app.ts                store instance, view state, paint(), toast, confirm
    render.ts             tab switching, feature classes, per-tab render
    theme.css             Apple Fitness dark theme (legacy styles, unchanged)
    components/           SetTable, Chart (+ stacked), Sheet, Toggle, BodyMap
    tabs/                 log, routine, progress, body, rank, settings; markup.ts = static markup from legacy
    sheets.ts restTimer.ts format.ts
```

**Rendering.** Templates use lit-html. `paint(el, template)` clears the container and renders fresh DOM. This matches legacy's `innerHTML` semantics (inputs reset, focus dropped), so behavior is identical. Events are delegated on the containers through the same `data-*` attributes legacy used. When a piece of text was a single text node in legacy, it is rendered from one string expression. Several adjacent text nodes shape glyphs slightly differently, and the screenshot tests compare with zero pixel tolerance.

**Network.** The only network APIs are `claude.use('db' | 'user' | 'downloads')`, reached through `src/platform/runtime.ts`. Outside claude.ai they are absent and the app runs local-only. `tests/e2e/network.spec.ts` asserts the page makes no other requests.

## Adding a feature behind a flag

Flags only hide UI. They never change or delete logged data.

1. Add an entry to `src/state/features.ts`: `[key, name, description, defaultOn]`. It shows up in Settings → Features automatically, stored in `AppState.feat[key]` and synced in the `features` doc.
2. If it only makes sense when another feature is on, add `key: 'parent'` to `FEATURE_DEPENDS_ON`. Its switch is then disabled while the parent is off.
3. Hide UI either with CSS keyed on the body class `.no-<key>` (in `theme.css`, applied by `applyFeatures()`), or by checking `isOn('<key>')` in the render code. Keep data-writing code paths independent of the flag, unless the flag's whole purpose is to stop creating that data.
4. Add a row for the flag to the `PROBES` table in `tests/e2e/settings.spec.ts`. The generic test then checks that turning it off hides the UI, leaves every persisted byte unchanged, and that turning it on brings the UI back.
5. If the feature needs new persisted data, add optional fields only, bump `SCHEMA_VERSION` with an add-only migration in `schema.ts`, and extend the round-trip test in `tests/unit/store.test.ts`.

## Tests

| Command                   | What it runs                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm run test:unit`       | Vitest: domain parity with legacy, insight thresholds, the muscle audit list, the store round trip and sync parity |
| `npm run test:e2e:dist`   | Playwright at 390×844 against `dist/index.html` (run `npm run build` first)                                        |
| `npm run test:e2e:legacy` | The same suite against `legacy/index.html`, which is where every baseline comes from                               |
| `npm test`                | Unit, then build, then e2e on dist                                                                                 |

- **Characterization.** Baselines in `tests/e2e/__snapshots__` (text, canonical SVG and 102 screenshot pages, zero-pixel tolerance) were recorded from legacy and are shared by both targets. Re-record **only against legacy**: `APP=legacy npx playwright test --update-snapshots`.
- **Determinism.** The browser clock is pinned to 2026-03-18 10:00 America/New_York, with locale en-US and DPR 2. Fixtures come from `tests/fixtures/generate.ts`, which uses a seeded PRNG and UTC-only date math (scenarios: steady, fatigue, mixed, early, empty).
- **Legacy parity in unit tests.** `tests/unit/legacyHarness.ts` runs the real legacy script in Node against a stub DOM. It only reads legacy/index.html and adds an export hook in memory, so domain functions and store writes can be compared with legacy on the same inputs.
- **Cloud.** `tests/e2e/helpers.ts` and `tests/unit/mockRuntime.ts` stand in for the artifact runtime (db, user, downloads) and record every write.

## Lint and format

`npm run lint` runs ESLint (flat config in `eslint.config.js`) and enforces readable names. Single-letter identifiers are allowed only for conventional lowercase loop and callback variables. The cryptic legacy globals are denylisted. `typescript-eslint` isn't an allowed dependency, so TypeScript is parsed by stripping types with Node's built-in `module.stripTypeScriptTypes`, which keeps line and column positions, and then using ESLint's own parser. Type-level checks come from `npm run typecheck` (strict `tsc`).

`npm run format` runs Prettier. Embedded-template formatting is off, because reflowing lit templates would change rendered whitespace. Files copied verbatim from legacy are in `.prettierignore`.

## Data schema

All persisted shapes are the legacy contract. Fields are never renamed, removed or reshaped. A new version may only add fields, through `src/state/schema.ts`.

### localStorage

| Key            | Contents                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `liftlog.v1`   | Main state `AppState`: `{units, days, routines?, profile?, feat?, status?, prevMode?, rkM?, rkH?, pbar?, schemaVersion?}` |
| `liftlog.sess` | Running workout `{day, rt, start}`, or `null`                                                                             |
| `liftlog.rest` | Running rest timer `{end, total, label}` (removed when stopped)                                                           |
| `liftlog.clip` | Copied day `{from, rt, sets: [{ex, w, r, rir, wu?/st?}]}`                                                                 |

- **Day** (`days["YYYY-MM-DD"]`): `{sets, rt, note?, dur?}`. `rt` is the routine name (`''` = none). `dur` is in minutes.
- **Set**: `{id, ex, w, r, rir?, wu?: true, st?: 'd'|'f', t}`. `wu` marks a warmup. `st` marks a drop or failure set. `rir: null` or a missing `rir` means unrated.
- **Profile**: `{sex, bw, h (cm), bf (%), log: [{d, bw, bf}]}`. **Status**: `[{d, goal: 'bulk'|'cut'|'maint'|'none', vac, fast}]`.
- `schemaVersion` was added by this refactor. Legacy data has none and loads as version 0. The `0 → 1` migration only adds the stamp, and it is written on the next normal save, never at load.

### Cloud (claude.ai artifact runtime db)

Collection `data/users/<user id>`:

| Doc            | Payload                                                                         |
| -------------- | ------------------------------------------------------------------------------- |
| `<YYYY-MM-DD>` | `{date, sets, rt, note?, dur?}` (`note`/`dur` only when set; never `undefined`) |
| `routines`     | `{routines}`                                                                    |
| `profile`      | `{profile}`                                                                     |
| `features`     | `{features}`                                                                    |
| `status`       | `{status}`                                                                      |

### Sync conflict rule

This is unchanged from legacy and lives in `src/state/store.ts` and `src/state/persistence/claudeDb.ts`.

1. **First sync on a device.** On the first snapshot that isn't from cache, dates that exist only locally are uploaded. So is each singleton doc (routines, profile, features, status) that the cloud lacks while the device has it.
2. **Every snapshot.** Each remote date replaces the local day for that date ("remote wins per date"). Each remote singleton that is present replaces the local value. Local dates missing from the snapshot are kept.
3. **Writes.** Every change is saved locally first. The cloud write is then queued per doc, so writes apply in order. A day with no sets deletes its doc. Network errors are ignored, and the local copy stays authoritative for this device.
4. **Known consequence.** Deletions don't propagate: a day deleted on one device is re-uploaded by another device on its next first sync. This is recorded in CHANGELOG.md under "Observed, not fixed".
