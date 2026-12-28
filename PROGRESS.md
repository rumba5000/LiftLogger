# Refactor progress

**Current phase:** all 6 phases are complete. The user said to continue through all phases without stopping.

## Done

- Toolchain: typescript, vite, vite-plugin-singlefile, vitest, @playwright/test, lit-html, eslint, prettier (allowed list only).
- `tests/fixtures/generate.ts`: deterministic generators using a seeded PRNG and UTC-only date math. TODAY is fixed at 2026-03-18 (Wed), and the browser clock is pinned to 10:00 America/New_York. Scenarios: `steady` (12 weeks), `fatigue`, `mixed` (kg, female, break, vacation, dropped/new lifts), `early`, `empty`.
- `tests/e2e/*`: Playwright at 390×844 (DPR 2, en-US, America/New_York) against `legacy/index.html`. `APP=dist` targets `dist/index.html`. Baselines in `tests/e2e/__snapshots__` are shared by both targets.
- Cloud sync is characterized with a mock `window.claude` runtime (db/user/downloads) in `tests/e2e/helpers.ts`.
- `tests/unit/fixtures.test.ts`: generator determinism, including in another timezone.

- Phase 2: pure domain modules are in `src/domain/` (oneRm, muscles, standards, rank, ffmi, status, sets, progress, calendar, session, routines, heatmap, plates, insights/). They have no globals; `now` is passed in.
- `tests/unit/legacyHarness.ts` runs the real legacy script inside Vitest against a stub DOM. legacy/index.html is only read; an export hook is added to the script text in memory. Parity tests compare each domain function with its legacy counterpart on the fixtures, on 60 randomized logs (insights), and on boundary cases: RIR cap, tier edges, threshold/height cap, FFMI bands, a fire/miss pair for each insight rule, and the muscle-mapping audit list plus a full mapping snapshot.
- Card-level aggregates that legacy computes inline in render functions (movers, effort, dist, balance, duration, report, PR table) can't be called directly in legacy. They are pinned by Vitest snapshots here, and the rendered results are compared with legacy by the e2e text snapshots.

- Phase 3: `src/state/store.ts` is the single owner of `liftlog.v1/.sess/.rest/.clip` and the cloud docs. Adapters: `persistence/local.ts`, `persistence/claudeDb.ts`, `platform/runtime.ts`, `platform/downloads.ts`. `schema.ts` holds SCHEMA_VERSION=1 and add-only migrations. `tests/unit/store.test.ts` checks a lossless round trip for legacy states (byte-identical apart from `schemaVersion`) and runs the same operations on legacy and the store, expecting identical db ops and localStorage. The conflict rule is documented in the README.

- Phase 4: the UI is rebuilt with lit-html. `src/ui/tabs/{log,routine,progress,body,rank,settings}.ts` hold the tabs. `src/ui/components/{SetTable,Chart,Sheet,Toggle,BodyMap}.ts` hold the components. `theme.css` is the 9 legacy style blocks, unchanged and in order. `tabs/markup.ts` holds the static markup, copied verbatim by script. `paint()` renders fresh DOM each time, keeping legacy's innerHTML semantics. Events are delegated through the same data-* attributes.
- Pixel parity: 19 screenshot tests (102 PNG pages) are pixel-identical (maxDiffPixels 0) between legacy and dist. Two renderer differences were found and resolved, both explained:
  1. lit inserts comment markers and sets bound attributes after static ones. This is invisible, so the SVG snapshot helper now compares canonical markup (comments dropped, attributes sorted). The SVG baselines were re-recorded from legacy; the text and PNG baselines are unchanged.
  2. Several adjacent text nodes are shaped differently from one node (sub-pixel glyph shifts, 3–56 px). Fixed in the source: every element whose text was a single node in legacy is rendered from one string expression.
- One test race was found and fixed: the exercise-page chart draws on the next animation frame in both legacy and dist. The test now waits for it.

- Phase 5: `npm run build` (tsc, then vite with vite-plugin-singlefile) produces one self-contained `dist/index.html` (~189 kB, 62 kB gzip). The modulepreload polyfill is disabled, so the bundle contains no fetch/XHR/WebSocket and no URLs. The only network APIs are `claude.use('db'|'user'|'downloads')`, reached through src/platform/runtime.ts. `tests/e2e/network.spec.ts` asserts no requests besides the page. The full e2e suite passes on dist.

- Phase 6: ESLint (readable-name rules; TypeScript parsed by stripping types with Node's `stripTypeScriptTypes` and then espree, since typescript-eslint isn't allowed) and Prettier (embedded template formatting off; verbatim files ignored). README covers architecture, schema, sync rule, adding a feature behind a flag, and tests. CHANGELOG lists the unavoidable differences with reasons, and the bugs observed but not fixed.

## How to run

- `npm run check` runs everything: typecheck, lint, format check, unit, build, then e2e on dist.
- `npm run test:e2e:legacy` / `npm run test:e2e:dist` run one target. `npm run test:unit` runs the unit tests.
- Re-baseline (legacy only, never against dist): `npx playwright test --update-snapshots`.

## Open issues / notes

- Legacy bugs found so far are in CHANGELOG.md under "Observed, not fixed".
- No ambiguous legacy behavior has come up so far.

## Next step

None; the refactor is done. Optional follow-ups: approve typescript-eslint for type-aware lint, and decide on the "Observed, not fixed" items in CHANGELOG.md.
