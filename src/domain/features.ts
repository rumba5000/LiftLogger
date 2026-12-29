/** Feature flags only hide UI. Logged data is never changed or deleted when one is off. */
export interface FeatureDef {
  key: string;
  name: string;
  description: string;
  defaultOn: boolean;
}
const LIST: [string, string, string, 0 | 1][] = [
  ['session', 'Workout session', 'Live bar with time, sets and volume, a Finish summary with PRs, and session notes.', 1],
  ['wake', 'Keep screen awake', 'Asks the phone to keep the screen on during a session.', 1],
  ['rest', 'Rest timer', 'Starts a countdown when you check off a set.', 0],
  ['types', 'Set types', 'Mark sets as warmup, drop or failure. Sets already marked keep their type and stay excluded from stats when this is off.', 1],
  ['rir', 'RIR', 'Reps-in-reserve column. Ratings you already logged are kept and still used in 1RM estimates.', 1],
  ['ss', 'Supersets', 'Group linked exercises in routines. Your links are kept when this is off.', 1],
  ['notes', 'Pinned exercise notes', 'Notes under exercise names, like seat height.', 1],
  ['plates', 'Plate calculator', 'Plates button for per-side loading.', 1],
  ['expages', 'Exercise pages', 'Tap an exercise name for records, a chart and history.', 1],
  ['insights', 'Insights', 'Multi-week pattern card on the Progress tab.', 1],
  ['movers', 'Top movers', 'Lifts that gained or lost the most over the last 4 weeks.', 1],
  ['e1x', '1RM details', 'Tap points on the 1RM chart, see trend numbers, PR markers and a session list with reasons.', 1],
  ['records', 'Records and training weights', 'Rep records and a % of 1RM table for the selected exercise.', 1],
  ['effort', 'Effort mix', 'Weekly sets split into hard, easy, unrated and warmup.', 1],
  ['dist', 'Muscle distribution', 'Sets per muscle compared with the previous period.', 1],
  ['balance', 'Balance over time', 'Weekly push:pull and quads:hamstrings ratios.', 1],
  ['duration', 'Workout duration', 'Minutes per session and sets per hour.', 1],
  ['strend', 'Strength rank over time', 'Your overall rank by week (needs the Rank tab).', 1],
  ['report', 'Monthly and yearly report', 'Sessions, sets, volume, PRs and biggest gains by month or year.', 1],
  ['rank', 'Rank tab', 'Strength tiers and FFMI.', 1],
  ['ffmi', 'FFMI mass rank', 'Fat-free mass index card on the Rank tab.', 1],
  ['focus', 'Focus and expiring cards', 'Rank tab hints about your weakest muscle group and bests leaving the window.', 1],
  ['conf', 'Confidence labels', 'High, medium or low badges on ranked lifts.', 1],
];
export const FEATURES: FeatureDef[] = LIST.map(([key, name, description, on]) => ({ key, name, description, defaultOn: !!on }));
export const FEATURE_DEFAULTS: Record<string, boolean> = Object.fromEntries(FEATURES.map(f => [f.key, f.defaultOn]));
/** A feature whose switch is disabled while its parent is off. */
export const FEATURE_DEPENDS_ON: Record<string, string> = { wake: 'session', ffmi: 'rank', focus: 'rank', conf: 'rank' };

/** Stored value when present, else the default. */
export const featureOn = (stored: Record<string, boolean> | undefined, key: string) => (stored && key in stored ? !!stored[key] : FEATURE_DEFAULTS[key]);
