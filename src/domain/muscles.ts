import raw from '../data/exercises.json';

/** The 20 detailed muscle groups used by the heatmap, rank and insights. */
export const MUSCLE_GROUPS = [
  'chest',
  'front delts',
  'side delts',
  'rear delts',
  'traps',
  'neck',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'lats',
  'upper back',
  'lower back',
  'glutes',
  'abductors',
  'adductors',
  'quads',
  'hamstrings',
  'calves',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

const GROUP_LABELS: Record<string, string> = {
  'front delts': 'Front delts',
  'side delts': 'Side delts',
  'rear delts': 'Rear delts',
  'upper back': 'Upper back',
  'lower back': 'Lower back',
};
export const groupLabel = (g: string) => GROUP_LABELS[g] || g[0].toUpperCase() + g.slice(1);

/** Sets credited to a muscle: primary target = 1 set, helper = 0.5. */
export const PRIMARY_CREDIT = 1;
export const SECONDARY_CREDIT = 0.5;

const SOURCE_TO_GROUP: Record<string, string> = {
  chest: 'chest',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  lats: 'lats',
  'middle back': 'upper back',
  'lower back': 'lower back',
  traps: 'traps',
  neck: 'neck',
  quadriceps: 'quads',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  calves: 'calves',
  adductors: 'adductors',
  abductors: 'abductors',
};

/**
 * Map an exercise to detailed groups. Starts from the database's coarse muscles, then refines by
 * movement pattern (presses vs raises vs rear-delt work, rows vs pulldowns, missing helpers).
 */
export function mapExerciseToGroups(name: string, sourcePrimary: string[], sourceSecondary: string[]): { primary: string[]; secondary: string[] } {
  const n = name.toLowerCase();
  const has = (...words: string[]) => words.some(x => n.includes(x));
  const primary = new Set<string>(),
    secondary = new Set<string>();
  const shoulderHeads = () => {
    if (
      has(
        'rear delt',
        'reverse fly',
        'reverse flye',
        'face pull',
        'bent over low-pulley side lateral',
        'rear lateral',
        'bent-over lateral',
        'bent over dumbbell rear',
        'posterior',
      )
    )
      return ['rear delts'];
    if (has('front raise', 'front plate raise', 'front dumbbell raise', 'front cable raise', 'front two-dumbbell', 'front incline dumbbell raise'))
      return ['front delts'];
    if (has('lateral raise', 'side lateral', 'upright', 'side raise', 'iron cross', 'lateral')) return ['side delts'];
    if (has('press', 'push', 'military', 'arnold', 'jerk', 'handstand', 'pike', 'clean', 'snatch', 'thruster')) return ['front delts', 'side delts'];
    return ['front delts', 'side delts'];
  };
  const convert = (m: string, into: Set<string>, isPrimary: boolean) => {
    if (m === 'shoulders') {
      if (!isPrimary) {
        // helper role: which head assists depends on the movement
        if (sourcePrimary.includes('chest') || sourcePrimary.includes('triceps')) return void into.add('front delts');
        if (
          has('row', 'pulldown', 'pull-down', 'pullup', 'pull-up', 'chin', 'pull up') ||
          sourcePrimary.includes('lats') ||
          sourcePrimary.includes('middle back')
        )
          return void into.add('rear delts');
        return void into.add(shoulderHeads()[0]);
      }
      const heads = shoulderHeads();
      into.add(heads[0]);
      if (heads[1]) secondary.add(heads[1]);
      return;
    }
    if (m === 'abdominals') {
      into.add(
        has(
          'twist',
          'oblique',
          'side bend',
          'russian',
          'woodchop',
          'wood chop',
          'windmill',
          'side plank',
          'side jackknife',
          'saxon',
          'landmine 180',
          'cable rotation',
          'pallof',
        )
          ? 'obliques'
          : 'abs',
      );
      return;
    }
    into.add(SOURCE_TO_GROUP[m] || m);
  };
  for (const m of sourcePrimary) convert(m, primary, true);
  for (const m of sourceSecondary) convert(m, secondary, false);
  // pattern rules: fill in muscles the source data often leaves out
  const pressy = has('press', 'bench', 'push-up', 'pushup', 'push up', 'dip');
  if (primary.has('chest') && pressy) {
    secondary.add('front delts');
    secondary.add('triceps');
  }
  if (primary.has('chest') && has('fly', 'flye', 'butterfly', 'pec deck', 'crossover')) secondary.add('front delts');
  if (has('row') && !has('upright', 'throw', 'narrow')) {
    if (!primary.has('lats') && !primary.has('upper back')) primary.add('upper back');
    secondary.add('lats');
    secondary.add('upper back');
    secondary.add('rear delts');
    secondary.add('biceps');
  }
  if (has('pulldown', 'pull-down', 'pullup', 'pull-up', 'pull up', 'chin-up', 'chinup', 'chin up', 'pullover')) {
    primary.add('lats');
    if (!has('pullover')) {
      secondary.add('biceps');
      secondary.add('upper back');
    }
  }
  if (has('squat', 'lunge', 'leg press', 'step-up', 'step up', 'split squat', 'hack squat', 'pistol') && !has('jump squat')) {
    primary.add('quads');
    secondary.add('glutes');
    secondary.add('adductors');
  }
  if (has('deadlift') && !has('romanian', 'stiff', 'single leg', 'single-leg')) {
    secondary.add('glutes');
    secondary.add('hamstrings');
    secondary.add('traps');
    secondary.add('forearms');
    secondary.add('quads');
  }
  if (has('romanian', 'stiff-leg', 'stiff leg', 'good morning')) {
    primary.add('hamstrings');
    secondary.add('glutes');
    secondary.add('lower back');
  }
  if (has('hip thrust', 'glute bridge', 'hip extension', 'glute kickback', 'donkey kick')) {
    primary.add('glutes');
    secondary.add('hamstrings');
  }
  if (has('shrug')) primary.add('traps');
  if (has('abductor', 'hip abduction', 'abduction')) primary.add('abductors');
  if (has('adductor', 'hip adduction')) primary.add('adductors');
  if (has('leg extension')) primary.add('quads');
  if (has('leg curl', 'hamstring curl', 'glute ham')) primary.add('hamstrings');
  if (has('calf raise', 'calf press', 'calves')) primary.add('calves');
  if (has('curl') && !has('leg curl', 'hamstring curl', 'wrist', 'glute', 'nordic', 'reverse curl') && !primary.has('hamstrings')) {
    primary.add('biceps');
    if (has('hammer')) secondary.add('forearms');
  }
  if (has('wrist curl', 'wrist roller', 'finger curl')) primary.add('forearms');
  if (has('pushdown', 'triceps extension', 'tricep extension', 'kickback', 'skullcrusher', 'skull crusher', 'lying triceps')) primary.add('triceps');
  if (has('overhead press', 'shoulder press', 'military press', 'arnold')) secondary.add('triceps');
  if (has('lateral raise', 'side lateral', 'upright')) secondary.add('traps');
  if (has('plank')) secondary.add('obliques');
  for (const x of primary) secondary.delete(x);
  return { primary: [...primary], secondary: [...secondary] };
}

export interface Exercise {
  name: string;
  equipment: string;
  /** coarse muscles from the source database */
  sourcePrimary: string[];
  sourceSecondary: string[];
  nameLower: string;
  /** detailed groups */
  primary: string[];
  secondary: string[];
}

type RawLibrary = { m: string[]; q: string[]; x: [string, number, number[], number[], string][] };

export function buildLibrary(data: RawLibrary): Exercise[] {
  const list = data.x.map(a => ({
    name: a[0],
    equipment: data.q[a[1]],
    sourcePrimary: a[2].map(i => data.m[i]),
    sourceSecondary: a[3].map(i => data.m[i]),
    nameLower: a[0].toLowerCase(),
  }));
  list.push({ name: 'Lateral Raise Machine', equipment: 'machine', sourcePrimary: ['shoulders'], sourceSecondary: [], nameLower: 'lateral raise machine' });
  return list.map(e => {
    const g = mapExerciseToGroups(e.name, e.sourcePrimary, e.sourceSecondary);
    return { ...e, primary: g.primary, secondary: g.secondary };
  });
}

export const LIBRARY: Exercise[] = buildLibrary(raw as RawLibrary);
export const EXERCISE_BY_NAME: Record<string, Exercise> = Object.fromEntries(LIBRARY.map(e => [e.name, e]));

/** Add one set's muscle credit for exercise `name` into `acc` (no-op for custom exercises). */
export function creditSet(acc: Record<string, number>, name: string) {
  const e = EXERCISE_BY_NAME[name];
  if (!e) return;
  for (const m of e.primary) acc[m] = (acc[m] || 0) + PRIMARY_CREDIT;
  for (const m of e.secondary) acc[m] = (acc[m] || 0) + SECONDARY_CREDIT;
}
