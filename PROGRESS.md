# Refactor progress

**Current phase:** 2 (domain extraction) is complete. Phase 3 is next. The user said to continue through all phases without stopping.

## Done
- Toolchain: typescript, vite, vite-plugin-singlefile, vitest, @playwright/test, lit-html, eslint, prettier (allowed list only).
- `tests/fixtures/generate.ts`: deterministic generators using a seeded PRNG and UTC-only date math. TODAY is fixed at 2026-03-18 (Wed), and the browser clock is pinned to 10:00 America/New_York. Scenarios: `steady` (12 weeks), `fatigue`, `mixed` (kg, female, break, vacation, dropped/new lifts), `early`, `empty`.
- `tests/e2e/*`: Playwright at 390×844 (DPR 2, en-US, America/New_York) against `legacy/index.html`. `APP=dist` targets `dist/index.html`. Baselines in `tests/e2e/__snapshots__` are shared by both targets.
- Cloud sync is characterized with a mock `window.claude` runtime (db/user/downloads) in `tests/e2e/helpers.ts`.
- `tests/unit/fixtures.test.ts`: generator determinism, including in another timezone.

- Phase 2: pure domain modules are in `src/domain/` (oneRm, muscles, standards, rank, ffmi, status, sets, progress, calendar, session, routines, heatmap, plates, insights/). They have no globals; `now` is passed in.
- `tests/unit/legacyHarness.ts` runs the real legacy script inside Vitest against a stub DOM. legacy/index.html is only read; an export hook is added to the script text in memory. Parity tests compare each domain function with its legacy counterpart on the fixtures, on 60 randomized logs (insights), and on boundary cases: RIR cap, tier edges, threshold/height cap, FFMI bands, a fire/miss pair for each insight rule, and the muscle-mapping audit list plus a full mapping snapshot.
- Card-level aggregates that legacy computes inline in render functions (movers, effort, dist, balance, duration, report, PR table) can't be called directly in legacy. They are pinned by Vitest snapshots here, and the rendered results are compared with legacy by the e2e text snapshots.

## How to run
- `npx playwright test` runs legacy (default). `APP=dist npx playwright test` runs dist.
- `npx vitest run` runs the unit tests.
- Re-baseline (legacy only, never against dist): `npx playwright test --update-snapshots`.

## Open issues / notes
- Legacy bugs found so far are in CHANGELOG.md under "Observed, not fixed".
- No ambiguous legacy behavior has come up so far.

## Next step
Phase 3: store.ts plus persistence adapters (local.ts, claudeDb.ts), SCHEMA_VERSION and add-only migrations, a legacy round-trip test, and the conflict rule in the README.
