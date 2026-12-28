# Lift log

A personal lifting log that runs as a single-file claude.ai artifact (added to the iPhone home screen).
This repository is a behavior-preserving TypeScript refactor of `legacy/index.html` (kept read-only for reference).

## Data schema

All persisted shapes are the legacy contract. Fields are never renamed, removed or reshaped. A new version may only add fields, through `src/state/schema.ts`.

### localStorage

| Key | Contents |
|---|---|
| `liftlog.v1` | Main state `AppState`: `{units, days, routines?, profile?, feat?, status?, prevMode?, rkM?, rkH?, pbar?, schemaVersion?}` |
| `liftlog.sess` | Running workout `{day, rt, start}`, or `null` |
| `liftlog.rest` | Running rest timer `{end, total, label}` (removed when stopped) |
| `liftlog.clip` | Copied day `{from, rt, sets: [{ex, w, r, rir, wu?/st?}]}` |

- **Day** (`days["YYYY-MM-DD"]`): `{sets, rt, note?, dur?}`. `rt` is the routine name (`''` = none). `dur` is in minutes.
- **Set**: `{id, ex, w, r, rir?, wu?: true, st?: 'd'|'f', t}`. `wu` marks a warmup. `st` marks a drop or failure set. `rir: null` or a missing `rir` means unrated.
- **Profile**: `{sex, bw, h (cm), bf (%), log: [{d, bw, bf}]}`. **Status**: `[{d, goal: 'bulk'|'cut'|'maint'|'none', vac, fast}]`.
- `schemaVersion` was added by this refactor. Legacy data has none and loads as version 0. The `0 → 1` migration only adds the stamp, and it is written on the next normal save, never at load.

### Cloud (claude.ai artifact runtime db)

Collection `data/users/<user id>`:

| Doc | Payload |
|---|---|
| `<YYYY-MM-DD>` | `{date, sets, rt, note?, dur?}` (`note`/`dur` only when set; never `undefined`) |
| `routines` | `{routines}` |
| `profile` | `{profile}` |
| `features` | `{features}` |
| `status` | `{status}` |

### Sync conflict rule

This is unchanged from legacy and lives in `src/state/store.ts` and `src/state/persistence/claudeDb.ts`.

1. **First sync on a device.** On the first snapshot that isn't from cache, dates that exist only locally are uploaded. So is each singleton doc (routines, profile, features, status) that the cloud lacks while the device has it.
2. **Every snapshot.** Each remote date replaces the local day for that date ("remote wins per date"). Each remote singleton that is present replaces the local value. Local dates missing from the snapshot are kept.
3. **Writes.** Every change is saved locally first. The cloud write is then queued per doc, so writes apply in order. A day with no sets deletes its doc. Network errors are ignored, and the local copy stays authoritative for this device.
4. **Known consequence.** Deletions don't propagate: a day deleted on one device is re-uploaded by another device on its next first sync. This is recorded in CHANGELOG.md under "Observed, not fixed".
