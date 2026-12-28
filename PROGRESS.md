# Refactor progress (React + TypeScript)

Spec: React + TS + Vite refactor of `legacy/index.html`, with a repository data layer ready for Supabase (no Supabase code), export/import, and a later design pass (Phase 7) from `design/`.
Branch: `refactor/react`. It is cut from the lit-html branch's Phase 3 commit (`3012a3a`), so no lit UI files ever exist here, and the improved tests/configs were copied from `refactor/typescript`.

**Current phase:** 2 (domain) is done. Phase 3 (data layer) is next. The user asked to continue through all phases.

## Done

- Phase 1: Playwright characterization suite against `legacy/index.html` at 390×844 (113 tests in 8 files). It covers set logging (W/D/F, RIR), editing past days, copy/paste/clear, the session flow, insights (5 fixtures), rank/FFMI, the heatmap, every Progress card, feature toggles (data kept), status, cloud sync (mock runtime), network isolation, and 19 screenshot tests (102 pages, zero-pixel tolerance). Deterministic 12-week fixtures are in `tests/fixtures/generate.ts`.
- Phase 2: `src/domain/` holds pure TS with no React or storage imports: oneRm, muscles, standards, rank, ffmi, progress, insights/, calendar, session, routines, heatmap, plates, status, sets, dates, format, types. `tests/unit/legacyHarness.ts` runs the real legacy script in Vitest against a stub DOM. Parity tests cover the fixtures, 60 randomized logs, the RIR cap, tier edges, the height cap, FFMI bands, a fire/miss pair per insight rule, and the muscle-mapping audit list. Subagents were not needed; the modules came from the lit branch, where they were already verified.

## Open issues / notes

- `design/` does not exist yet, so Phase 7 cannot start until it is added.
- `@testing-library/react` is allowed but needs a DOM environment (jsdom/happy-dom are not allowed), so UI is tested with Playwright only.

## Next step

Phase 3: `src/data` holds the repository (async entity API), localAdapter, claudeDbAdapter, schema/migrations and exportImport, plus a round-trip test.
