# Refactor progress

**Current phase:** 1 (characterization tests) is complete and waiting for human review. Phase 2 has not started.

## Done
- Toolchain: typescript, vite, vite-plugin-singlefile, vitest, @playwright/test, lit-html, eslint, prettier (allowed list only).
- `tests/fixtures/generate.ts`: deterministic generators using a seeded PRNG and UTC-only date math. TODAY is fixed at 2026-03-18 (Wed), and the browser clock is pinned to 10:00 America/New_York. Scenarios: `steady` (12 weeks), `fatigue`, `mixed` (kg, female, break, vacation, dropped/new lifts), `early`, `empty`.
- `tests/e2e/*`: Playwright at 390×844 (DPR 2, en-US, America/New_York) against `legacy/index.html`. `APP=dist` targets `dist/index.html`. Baselines in `tests/e2e/__snapshots__` are shared by both targets.
- Cloud sync is characterized with a mock `window.claude` runtime (db/user/downloads) in `tests/e2e/helpers.ts`.
- `tests/unit/fixtures.test.ts`: generator determinism, including in another timezone.

## How to run
- `npx playwright test` runs legacy (default). `APP=dist npx playwright test` runs dist.
- `npx vitest run` runs the unit tests.
- Re-baseline (legacy only, never against dist): `npx playwright test --update-snapshots`.

## Open issues / notes
- Legacy bugs found so far are in CHANGELOG.md under "Observed, not fixed".
- No ambiguous legacy behavior has come up so far.

## Next step
Phase 2: extract pure domain logic into src/domain with Vitest parity tests (oneRm, muscles, standards, rank, ffmi, progress, insights).
