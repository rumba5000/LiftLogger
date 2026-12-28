# Changelog

## Unreleased: TypeScript refactor (behavior-preserving)

Work in progress. See PROGRESS.md.

### Observed, not fixed

These are legacy behaviors noticed during the refactor. They are preserved exactly, as the refactor rules require, and recorded here for a later decision.

1. **Remote deletions can come back.** Cloud sync only adds or overwrites days from the remote snapshot. A day cleared on device A stays in device B's local copy. On B's next launch, the first snapshot uploads it again as "only on this device". (legacy `index.html` ~L1328–1331)
2. **Height drifts when the profile is saved in lb.** The height field shows `Math.round(h / 2.54)` inches, and Save recomputes `h` from those rounded inches. Saving the profile without touching height can change it (178 cm becomes 177.8 cm). (~L1204–1206)
3. **Header counters include planned and warmup-only days.** "Week streak" and "sessions all-time" count every key in `S.days`, including future-dated (planned) days. "Days this month" also counts days that only have warmup sets. (~L443–452)
4. **A stale rest timer can linger in storage.** If the app loads with the rest-timer feature off and a running timer saved in `liftlog.rest`, the timer is dropped in memory but the stored key stays until a timer is next stopped. (~L612)
