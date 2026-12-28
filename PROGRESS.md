# Refactor progress (React + TypeScript)

Spec: React + TS + Vite refactor of `legacy/index.html`, with a repository data layer ready for Supabase (no Supabase code), export/import, and a later design pass (Phase 7) from `design/`.
Branch: `refactor/react`. It is cut from the lit-html branch's Phase 3 commit (`3012a3a`), so no lit UI files ever exist here, and the improved tests/configs were copied from `refactor/typescript`.

**Current phase:** 6 (build and hygiene) is complete. STOPPED for human review before Phase 7 (as the spec requires); `design/` does not exist yet either.

## Done

- Phase 1: Playwright characterization suite against `legacy/index.html` at 390×844 (113 tests in 8 files). It covers set logging (W/D/F, RIR), editing past days, copy/paste/clear, the session flow, insights (5 fixtures), rank/FFMI, the heatmap, every Progress card, feature toggles (data kept), status, cloud sync (mock runtime), network isolation, and 19 screenshot tests (102 pages, zero-pixel tolerance). Deterministic 12-week fixtures are in `tests/fixtures/generate.ts`.
- Phase 2: `src/domain/` holds pure TS with no React or storage imports: oneRm, muscles, standards, rank, ffmi, progress, insights/, calendar, session, routines, heatmap, plates, status, sets, dates, format, types. `tests/unit/legacyHarness.ts` runs the real legacy script in Vitest against a stub DOM. Parity tests cover the fixtures, 60 randomized logs, the RIR cap, tier edges, the height cap, FFMI bands, a fire/miss pair per insight rule, and the muscle-mapping audit list. Subagents were not needed; the modules came from the lit branch, where they were already verified.

- Phase 3: `src/data/` holds the data layer. `schema.ts` has the types, SCHEMA_VERSION=1 and add-only migrations. `repository.ts` has the async entity-based `StorageAdapter` interface and the `Repository`, the only reader/writer: it gives sync `state` for rendering, entity writes, subscribe, and the legacy sync rules in `connectRemote`. `adapters/localAdapter.ts` handles liftlog.v1/.sess/.rest/.clip. `adapters/claudeDbAdapter.ts` handles the artifact db with ordered per-doc writes that send the current value at run time, as legacy. `exportImport.ts` handles export, validated import (export or legacy backup), the count preview, and merge/replace. Tests: a byte-identical legacy load/save round trip; repository vs legacy op-by-op (db ops and localStorage); migrate → export → import(replace) deep-equal for every legacy state; validation errors; merge semantics. 131/131 unit.

- Phase 4 / Log: React shell. `src/ui/*/markup.tsx` is generated from legacy's static markup with verbatim text/whitespace (generator: scratch `tojsx.py`, logic described in README). `ui/app/store.ts` has the view model: `paint(id, jsx)` gives legacy innerHTML semantics (fresh DOM, stale until repainted), and setText handles static texts. Events are native, delegated on the same static containers as legacy (keeps change-vs-input semantics). Theme: `src/theme/tokens.css` plus `app.css` (legacy rules with literals replaced by tokens). Log + session e2e 27/27 on dist; 9 Log screenshot tests pixel-identical.
- Phase 4 / Progress: every card is ported. The SVG snapshot helper now writes inline styles in CSSOM form (React sets styles through the CSSOM, so `cursor:pointer` serializes as `cursor: pointer;`). The baselines were re-recorded from legacy, and only that formatting changed (2 files). Progress e2e 19/19 on dist; 4 Progress screenshot tests pixel-identical.
- Phase 4 / Body: heatmap windows, muscle taps, sets-per-week list. Heatmap e2e 2/2 on dist; both Body screenshot tests (steady + mixed) pixel-identical.
- Phase 4 / Rank: hero, ladder, focus/expiring, ranked lifts, rank map, window/machine/height toggles, profile form, FFMI (chart in a Slot). The rank window moved into shared view state (`ui.rankWindow`), so Progress doesn't import Rank. Body/Rank e2e 7/7 on dist; 3 Rank screenshot tests pixel-identical.
- Phase 4 / Settings: status, features, previous column, units, backup/restore, clear/demo, plus the new export/import card (`src/ui/settings/exportImport.tsx`) at the end of the section. Screenshot tests hide `#xcard` so every legacy pixel stays comparable, and the card has its own dist-only screenshot. `tests/e2e/exportImport.spec.ts` (dist only, 6 tests) covers export, validation, preview, merge, replace with confirm/cancel, the automatic export before writing, and the file picker. Markup generator moved into the repo: `src/ui/tools/generate-markup.py`.
- Phase 4 totals: dist e2e 120/120 (113 characterization + 7 new); legacy 113/113 (7 new-feature tests skipped); unit 131/131.
- Phase 5: `supabase/schema.sql` is a draft. It has the users, days, sets, routines, profile, profile_log, features and status tables; id/user_id/created_at/updated_at on every user table; tombstones; updated_at triggers; incremental-sync indexes; and RLS so every row is limited to auth.uid(). `docs/supabase-migration.md` covers the field mapping, the offline-first outbox, last-write-wins per set id, tombstones, and the remaining steps. No SDK installed, no code connects.

- Phase 6: single-file build (434 kB, 134 kB gzip; React production runtime, no network code); full e2e on dist; ESLint (TS via type stripping, TSX via rolldown transformSync, inline jsx-uses-vars rule) and Prettier; README (architecture, data flow, rendering model, adding a screen or a feature flag, tests); CHANGELOG.

## Open issues / notes

- `design/` does not exist yet, so Phase 7 cannot start until it is added.
- React 19 ships no types and `@types/react` is not on the allowed list, so `src/types/react.d.ts` declares the small React API surface used. Recommend approving @types/react + @types/react-dom.
- `@testing-library/react` is allowed but needs a DOM environment (jsdom/happy-dom are not allowed), so UI is tested with Playwright only.

## Next step

Wait for the user to approve the Phase 6 report and add `design/` (log.png, progress.png, body.png, rank.png, settings.png, changes.md). Then do Phase 7: tokens first, then Log → Progress → Body → Rank → Settings, styles and markup only.
