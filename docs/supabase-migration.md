# Moving Lift log to Supabase (plan)

Status: **preparation only.** No Supabase SDK is installed and nothing connects to Supabase. The app still stores data on the device (localStorage) and syncs through the claude.ai artifact database exactly as before. This document and `supabase/schema.sql` describe how to switch later.

## Where the seam is

All persisted data goes through `src/data/repository.ts`:

- `Repository` is the only module that reads or writes stored data. The UI reads `repo.state` and calls entity methods (`upsertDay`, `deleteDay`, `saveRoutines`, `saveProfile`, `saveFeatures`, `saveStatus`, `savePreferences`, `subscribe`).
- `StorageAdapter` is the async, entity-based interface a backend implements. Today there are two:
  - `adapters/localAdapter.ts`: the primary copy (`liftlog.v1`, `.sess`, `.rest`, `.clip`).
  - `adapters/claudeDbAdapter.ts`: the claude.ai artifact db (collection `data/users/<id>`).
- `Repository.connectRemote(hooks, connect)` attaches a remote adapter. A `supabaseAdapter` plugs in here, either replacing the claude.ai adapter or running next to it during the migration.

## Field mapping

| Current (localStorage `liftlog.v1` / artifact db doc)               | Supabase                                                                                                                                                                                                         |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `units`, `prevMode`, `pbar`, `rkM`, `rkH`, `schemaVersion`          | `users.units`, `prev_mode`, `plate_bar`, `rank_machines`, `rank_height`, `schema_version`                                                                                                                        |
| `days["YYYY-MM-DD"]` / doc `<date>` `{date, sets, rt, note?, dur?}` | `days` row: `date`, `routine_tag` (`rt`), `note`, `duration_min` (`dur`)                                                                                                                                         |
| set `{id, ex, w, r, rir?, wu?, st?, t}`                             | `sets` row: `client_id` (`id`), `exercise` (`ex`), `weight` (`w`), `reps` (`r`), `rir`, `warmup` (`wu`), `set_type` (`st`), `logged_at` (`t`, ms → timestamptz), `position` (index in the day), `day_id`, `date` |
| `routines[]` / doc `routines` `{routines}`                          | `routines` rows: `position`, `name`, `items` (jsonb array of `{ex, sets, w, r, note, rest?, ss?}`)                                                                                                               |
| `profile {sex, bw, h, bf}` / doc `profile`                          | `profile` row: `sex`, `bodyweight`, `height_cm`, `body_fat`                                                                                                                                                      |
| `profile.log[] {d, bw, bf}`                                         | `profile_log` rows: `date`, `bodyweight`, `body_fat`                                                                                                                                                             |
| `feat {key: bool}` / doc `features`                                 | `features` rows: `key`, `enabled`                                                                                                                                                                                |
| `status[] {d, goal, vac, fast}` / doc `status`                      | `status` rows: `effective_date`, `goal`, `vacation`, `fasting`                                                                                                                                                   |
| `liftlog.sess`, `liftlog.rest`, `liftlog.clip`                      | stay device-only (not synced)                                                                                                                                                                                    |

Notes:

- `rir: null` and a missing `rir` both map to SQL `null`. Reading back, write `rir: null` only for sets that had the key, if byte-exact round trips matter. Otherwise omit it; both mean "unrated".
- Weights are stored in whichever units the user logged them in, as today (switching units relabels, it doesn't convert).
- `items` stays jsonb because routines are small, edited as a whole, and have no cross-row queries.

## Offline-first sync and conflict plan

1. **The local copy is the primary one.** Every change is written to localStorage first, synchronously, exactly as now. The UI never waits for the network.
2. **Outbox.** The Supabase adapter queues each entity write (the latest value per row key, as the claude.ai adapter already does per doc) and pushes when online. Upserts use the natural keys: `sets (user_id, client_id)`, `days (user_id, date)`, `profile_log (user_id, date)`, `features (user_id, key)`, `status (user_id, effective_date)`.
3. **Pull.** On start and on Supabase Realtime events, fetch rows with `updated_at > last_pulled_at` (`user_id, updated_at` indexes exist for this), merge them into the local copy, and advance `last_pulled_at`.
4. **Conflicts: last write wins per set id.** Each set is resolved on its own using `updated_at` (the server sets it with a trigger; the client sends its own timestamp for queued writes made offline). A day's sets are the union of its live set rows, so two devices adding sets to the same day both keep their sets. Day fields (`routine_tag`, `note`, `duration_min`), profile, features and status rows also resolve last-write-wins per row.
5. **Deletes are tombstones.** Clearing a day or removing a set sets `deleted_at` rather than deleting the row, so the delete reaches other devices. This fixes the current "deleted days can come back" behavior (CHANGELOG, "Observed, not fixed" #1) once Supabase is live. The claude.ai path keeps the legacy behavior until then.
6. **Routines** are rewritten as a whole list (as today). Conflicting edits on two devices resolve last-write-wins on the routine rows.

## Remaining steps before Supabase can be switched on

1. Approve the `@supabase/supabase-js` dependency (it is not on the allowed list; ask first).
2. Create the project and apply `supabase/schema.sql`. Review the RLS policies and run the Supabase advisor.
3. Add auth: choose a sign-in method (magic link or OAuth) and a minimal sign-in UI. This is new UI and needs a design decision.
4. Write `src/data/adapters/supabaseAdapter.ts` implementing `StorageAdapter`:
   - map entities ↔ rows as in the table above;
   - add the outbox with retry and backoff, and persist it so offline writes survive reloads;
   - pull since `last_pulled_at`, subscribe through Realtime, and emit `RemoteData` to `subscribe()`;
   - add tombstone support: `deleteDay` / set removal → `deleted_at`.
5. Extend `Repository.connectRemote` for per-set merging (today remote days replace local days per date). Add unit tests modeled on `tests/unit/repository.test.ts`, with a fake Supabase client.
6. One-time migration of existing data on first sign-in: upload the local copy, which already holds the claude.ai-synced data. The `exportImport` module can produce a backup first, using the same automatic export the import flow uses.
7. Decide how long to keep the claude.ai artifact db adapter running in parallel, then switch `connectRemote` to the Supabase adapter.
8. Update the network e2e test: the app will then legitimately call the Supabase URL.
