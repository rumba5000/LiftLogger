# Refactor progress (React + TypeScript)

Spec: React + TS + Vite refactor of `legacy/index.html`, with a repository data layer ready for Supabase (no Supabase code), export/import, and a later design pass (Phase 7) from `design/`.
Branch: `refactor/react`. It is cut from the lit-html branch's Phase 3 commit (`3012a3a`), so no lit UI files ever exist here, and the improved tests/configs were copied from `refactor/typescript`.

**Current phase:** 4 (screens): Log, Progress, Body and Rank are done; Settings is next. The user asked to continue through all phases.

## Done

- Phase 1: Playwright characterization suite against `legacy/index.html` at 390×844 (113 tests in 8 files). It covers set logging (W/D/F, RIR), editing past days, copy/paste/clear, the session flow, insights (5 fixtures), rank/FFMI, the heatmap, every Progress card, feature toggles (data kept), status, cloud sync (mock runtime), network isolation, and 19 screenshot tests (102 pages, zero-pixel tolerance). Deterministic 12-week fixtures are in `tests/fixtures/generate.ts`.
- Phase 2: `src/domain/` holds pure TS with no React or storage imports: oneRm, muscles, standards, rank, ffmi, progress, insights/, calendar, session, routines, heatmap, plates, status, sets, dates, format, types. `tests/unit/legacyHarness.ts` runs the real legacy script in Vitest against a stub DOM. Parity tests cover the fixtures, 60 randomized logs, the RIR cap, tier edges, the height cap, FFMI bands, a fire/miss pair per insight rule, and the muscle-mapping audit list. Subagents were not needed; the modules came from the lit branch, where they were already verified.

- Phase 3: `src/data/` holds the data layer. `schema.ts` has the types, SCHEMA_VERSION=1 and add-only migrations. `repository.ts` has the async entity-based `StorageAdapter` interface and the `Repository`, the only reader/writer: it gives sync `state` for rendering, entity writes, subscribe, and the legacy sync rules in `connectRemote`. `adapters/localAdapter.ts` handles liftlog.v1/.sess/.rest/.clip. `adapters/claudeDbAdapter.ts` handles the artifact db with ordered per-doc writes that send the current value at run time, as legacy. `exportImport.ts` handles export, validated import (export or legacy backup), the count preview, and merge/replace. Tests: a byte-identical legacy load/save round trip; repository vs legacy op-by-op (db ops and localStorage); migrate → export → import(replace) deep-equal for every legacy state; validation errors; merge semantics. 131/131 unit.

- Phase 4 / Log: React shell. `src/ui/*/markup.tsx` is generated from legacy's static markup with verbatim text/whitespace (generator: scratch `tojsx.py`, logic described in README). `ui/app/store.ts` has the view model: `paint(id, jsx)` gives legacy innerHTML semantics (fresh DOM, stale until repainted), and setText handles static texts. Events are native, delegated on the same static containers as legacy (keeps change-vs-input semantics). Theme: `src/theme/tokens.css` plus `app.css` (legacy rules with literals replaced by tokens). Log + session e2e 27/27 on dist; 9 Log screenshot tests pixel-identical.
- Phase 4 / Progress: every card is ported. The SVG snapshot helper now writes inline styles in CSSOM form (React sets styles through the CSSOM, so `cursor:pointer` serializes as `cursor: pointer;`). The baselines were re-recorded from legacy, and only that formatting changed (2 files). Progress e2e 19/19 on dist; 4 Progress screenshot tests pixel-identical.
- Phase 4 / Body: heatmap windows, muscle taps, sets-per-week list. Heatmap e2e 2/2 on dist; both Body screenshot tests (steady + mixed) pixel-identical.
- Phase 4 / Rank: hero, ladder, focus/expiring, ranked lifts, rank map, window/machine/height toggles, profile form, FFMI (chart in a Slot). The rank window moved into shared view state (`ui.rankWindow`), so Progress doesn't import Rank. Body/Rank e2e 7/7 on dist; 3 Rank screenshot tests pixel-identical.

## Open issues / notes

- `design/` does not exist yet, so Phase 7 cannot start until it is added.
- React 19 ships no types and `@types/react` is not on the allowed list, so `src/types/react.d.ts` declares the small React API surface used. Recommend approving @types/react + @types/react-dom.
- `@testing-library/react` is allowed but needs a DOM environment (jsdom/happy-dom are not allowed), so UI is tested with Playwright only.

## Next step

Phase 4: React screens one at a time (Log → Progress → Body → Rank → Settings), each screen's e2e green before its commit; tokens in src/theme/tokens.css.
