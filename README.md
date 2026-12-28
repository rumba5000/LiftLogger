# Lift log

A personal lifting log that runs as a single-file claude.ai artifact (added to the iPhone home screen).
This repository refactors `legacy/index.html` (kept read-only for reference) to **React + TypeScript + Vite** with no change in looks, behavior or stored data. `npm run build` emits one self-contained `dist/index.html`; publish that file as the artifact.

## Quick start

```sh
npm install
npx playwright install chromium   # once, for e2e tests
npm run build                     # tsc + vite (+ singlefile) → dist/index.html
npm run check                     # typecheck, lint, format check, unit tests, build, e2e on dist
```

## Architecture

```
src/
  main.tsx                 boot: mount React into <body>, wire screens, first paint, connect the artifact db
  theme/tokens.css         every design token (colors, type, spacing, radii); the only place values live
  theme/app.css            legacy CSS rules (same order), using only tokens
  domain/                  pure TypeScript, no React or storage imports: e1RM, muscle mapping, standards and
                           tiers, FFMI, insights/, progress metrics, routines, calendar, heatmap, plates, features
  data/
    schema.ts              persisted types, SCHEMA_VERSION, add-only migrations
    repository.ts          StorageAdapter interface + Repository (the ONLY module touching persisted data)
    adapters/localAdapter.ts     localStorage: liftlog.v1 / .sess / .rest / .clip
    adapters/claudeDbAdapter.ts  claude.ai artifact db: data/users/<id>
    exportImport.ts        JSON export, validated import (export or legacy backup), preview counts, merge/replace
    exercises.json         764-exercise library (compact m/q/x), verbatim from legacy
  platform/                runtime (claude.use), downloads, wake lock, audio, viewport fit
  ui/
    app/                   store.ts (repo instance, view state, paint/setText), frame.tsx (App, toast, confirm,
                           sheet), restTimer.ts, markup.ts (helpers for generated markup), frameMarkup.tsx
    components/            SetTable, Chart (+ stacked), BodyMap, Slot, Toggle
    log/ progress/ body/ rank/ settings/   one folder per screen: markup.tsx (generated) + screen module(s)
    tools/generate-markup.py               regenerates the markup.tsx files from legacy/index.html
supabase/schema.sql        draft Postgres schema with RLS (documentation only; nothing connects)
docs/supabase-migration.md field mapping, sync/conflict plan, remaining steps
```

### Data flow

```
user action ─► screen handler ─► Repository.upsertDay / saveRoutines / … ─► LocalAdapter (localStorage, sync)
                     │                                                    └► ClaudeDbAdapter (queued per doc)
                     └► paint(container, jsx) / setText(id, …) ─► React render (flushed synchronously)
artifact db snapshot ─► Repository.connectRemote (legacy merge rules) ─► persist ─► repaint visible tab
```

- `repo.state` is a synchronous, read-only snapshot used for rendering. Writes go through the Repository's entity methods only, and their async signatures leave room for a network backend (Supabase).
- **Sync conflict rule** (unchanged from legacy):
  - **First sync on a device:** the first non-cached snapshot uploads the dates and the singleton docs (routines, profile, features, status) that exist only on this device.
  - **Every snapshot:** remote days replace local days per date, and present remote singletons replace local values.
  - **Deletes:** local dates the remote lacks are kept, so deletions don't propagate (see CHANGELOG).
  - **Writes:** each change is queued per doc and sends the value current when it runs. Network errors are ignored.

### Rendering model (how parity with legacy is kept)

Legacy updated the page in two ways: it rebuilt containers with `innerHTML`, and it set text, `hidden` and classes on static elements. The React port keeps both:

- **Static markup** (`*/markup.tsx`) is generated from legacy's HTML with verbatim text and whitespace. Each element with an id reads its dynamic props from the view model.
- **`paint(id, jsx)`** replaces a container's children. They are remounted with fresh DOM (inputs reset, focus dropped) and stay as painted until painted again, exactly like `innerHTML`. Rendering is flushed synchronously, so handlers can focus or scroll right after painting.
- **Events** are native listeners delegated on the same static containers legacy used. This keeps legacy's `change`-vs-`input` semantics; React's `onChange` fires on every keystroke.
- **Text nodes:** text that legacy rendered as one node is emitted as one string. Adjacent text nodes shape glyphs a sub-pixel differently, and screenshot tests use zero tolerance.

## Adding a screen

1. Add a tab button and a `<section id="tab-<name>" hidden>` with static markup. Either add the markup to a new `src/ui/<name>/markup.tsx`, following the generated components' pattern (`attrs(p, id)` / `kids(p, id, …)` on elements that change), or write plain JSX.
2. Create `src/ui/<name>/<name>.tsx` with `render<Name>()`, which builds content with `paint(id, jsx)` / `setText(id, …)` from `repo.state`, and `init<Name>()`, which attaches delegated listeners once.
3. Register it in `src/ui/screens.ts`: call `init<Name>()` and `registerScreen('<tab>', render<Name>)`. Render it from `App` in `src/ui/app/frame.tsx`.
4. Read and write data only through `repo` (`src/ui/app/store.ts`). Put calculations in `src/domain` with unit tests.
5. Add e2e tests and screenshot pages in `tests/e2e`.

## Adding a feature flag

Flags only hide UI. They never change or delete data.

1. Add `[key, name, description, defaultOn]` to `src/domain/features.ts`. Settings → Features lists it automatically, and it is stored in `AppState.feat` and synced in the `features` doc.
2. For a sub-feature, add `key: 'parent'` to `FEATURE_DEPENDS_ON`. Its switch is disabled while the parent is off.
3. Hide UI with CSS on the body class `.no-<key>` (in `src/theme/app.css`, applied by `applyFeatures()`), or with `isOn('<key>')` in render code.
4. Add a probe to `PROBES` in `tests/e2e/settings.spec.ts`. The generic test checks that turning the flag off hides the UI and leaves stored data byte-identical, and that turning it on brings the UI back.

## Data schema

| localStorage key | Contents                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| `liftlog.v1`     | `AppState`: `{units, days, routines?, profile?, feat?, status?, prevMode?, rkM?, rkH?, pbar?, schemaVersion?}` |
| `liftlog.sess`   | running workout `{day, rt, start}` or `null`                                                                   |
| `liftlog.rest`   | running rest timer `{end, total, label}`                                                                       |
| `liftlog.clip`   | copied day `{from, rt, sets}`                                                                                  |

- Day: `{sets, rt, note?, dur?}`. Set: `{id, ex, w, r, rir?, wu?: true, st?: 'd'|'f', t}`.
- Artifact db collection `data/users/<id>`: one doc per date `{date, sets, rt, note?, dur?}`, plus the docs `routines`, `profile`, `features` and `status`.
- `schemaVersion` (currently 1) was added by this refactor. Migrations only add, and a legacy state round-trips byte-identically apart from the stamp.

## Export and import

Settings → **Export and import** (the one new feature):

- **Export** downloads the full dataset as JSON.
- **Import** accepts an export or a legacy "Copy backup" file, validates it, and shows counts (now vs. in file) before anything changes.
- **Merge** unites days, with last write winning per set id. **Replace** asks for confirmation; parts the file lacks are kept.
- An automatic export of the current data is downloaded before any import is written.

## Tests

| Command                   | What it runs                                                                                                                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:unit`       | Vitest. Domain parity with the real legacy script (`tests/unit/legacyHarness.ts`), insight thresholds, the muscle audit list, a repository vs legacy op-by-op check, and the legacy round trip through migrate → export → import. |
| `npm run test:e2e:dist`   | Playwright at 390×844 against `dist/index.html` (build first).                                                                                                                                                                    |
| `npm run test:e2e:legacy` | The same characterization suite against `legacy/index.html`, which is where the baselines come from. New-feature tests are skipped.                                                                                               |

- Baselines in `tests/e2e/__snapshots__` are text, canonical SVG and 102 screenshot pages at zero-pixel tolerance. They are recorded from legacy and shared by both targets: `APP=legacy npx playwright test --update-snapshots`. The export/import card is excluded from legacy pages and has its own dist-only screenshot.
- Determinism: the clock is pinned (2026-03-18 10:00 America/New_York), with locale en-US and seeded fixtures from `tests/fixtures/generate.ts`.

## Lint, format, types

- `npm run lint`: ESLint with readable-name rules. `typescript-eslint` isn't an allowed dependency, so `.ts` files are type-stripped with Node's `module.stripTypeScriptTypes` (exact positions). `.tsx` files go through rolldown's `transformSync` from the Vite toolchain (approximate positions). An inline `jsx-uses-vars` rule marks JSX component references as used.
- `npm run format`: Prettier. Generated and verbatim files are listed in `.prettierignore`.
- `npm run typecheck`: strict `tsc` over `src`. React 19 ships no type definitions and `@types/react` isn't allowed, so `src/types/react.d.ts` declares the small API surface used. Replace it with `@types/react` / `@types/react-dom` if approved.
