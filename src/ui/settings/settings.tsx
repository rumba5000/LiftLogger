/** Settings screen: status context, feature switches, previous-column mode, units, backup/restore, sample data. */
import { Fragment } from 'react';
import { toYmd } from '../../domain/dates';
import { FEATURE_DEPENDS_ON, FEATURES } from '../../domain/features';
import { uid } from '../../domain/sets';
import { GOAL_NAMES, GOALS, statusAt } from '../../domain/status';
import type { AppState, DayLog, StatusEntry } from '../../domain/types';
import { downloadsAvailable, saveFile } from '../../platform/downloads';
import { setWakeLock } from '../../platform/wakeLock';
import { applyFeatures, ask, toast } from '../app/frame';
import { stopRest } from '../app/restTimer';
import { byId, input, isOn, paint, render, repo } from '../app/store';
import { FeatureToggle } from '../components/Toggle';
import { monthDay } from '../format';
import { grid } from '../log/log';
import { renderProfile } from '../rank/rank';
import { renderAll } from '../render';
import { ExportImportCard, initExportImport } from './exportImport';

// ---------- status ----------
function renderStatus() {
  const cur = statusAt(repo.state.status, toYmd(new Date()));
  if (!input('sdate').value) input('sdate').value = toYmd(new Date());
  paint(
    'sgoal',
    GOALS.map(([k, l]) => (
      <button data-g={k} className={cur.goal === k ? 'on' : ''} key={k}>
        {l}
      </button>
    )),
  );
  for (const b of document.querySelectorAll<HTMLElement>('[data-sf]')) b.setAttribute('aria-checked', String(!!cur[b.dataset.sf as 'vac' | 'fast']));
  const recent = (repo.state.status || [])
    .slice()
    .sort((a, b) => (a.d < b.d ? 1 : -1))
    .slice(0, 6);
  paint(
    'shist',
    recent.length
      ? recent.map((e, i) => (
          <Fragment key={e.d}>
            {`${i ? ' · ' : 'History: '}${monthDay(e.d)}: ${GOAL_NAMES[e.goal]}${e.vac ? ', vacation' : ''}${e.fast ? ', fasting' : ''} `}
            <button data-sx={e.d} style={{ minHeight: '28px', padding: '0 8px', fontSize: '12px' }} aria-label="Remove this entry">
              ✕
            </button>
          </Fragment>
        ))
      : null,
  );
}
/** Dated change: applies from the chosen date, inheriting whatever was in effect then. */
function setStatus(patch: Partial<StatusEntry>) {
  const d = input('sdate').value || toYmd(new Date());
  const base: Partial<StatusEntry> = { ...statusAt(repo.state.status, d) } as Partial<StatusEntry>;
  delete base.d;
  const entry = { ...base, ...patch, d } as StatusEntry;
  void repo.saveStatus((repo.state.status || []).filter(x => x.d !== d).concat(entry));
  renderStatus();
  toast('Status updated from ' + monthDay(d));
}

// ---------- features ----------
function renderFeatures() {
  paint(
    'feats',
    FEATURES.map(({ key, name, description }) => {
      const parent = FEATURE_DEPENDS_ON[key];
      const off = !!parent && !isOn(parent);
      return (
        <div className="feat" style={off ? { opacity: '.45' } : undefined} key={key}>
          <div>
            <b>{name}</b>
            <p>{description + (off ? ` Needs ${FEATURES.find(f => f.key === parent)!.name} on.` : '')}</p>
          </div>
          <FeatureToggle k={key} label={name} checked={isOn(key)} disabled={off} />
        </div>
      );
    }),
  );
}

export function renderSettings() {
  renderFeatures();
  renderStatus();
  for (const b of byId('units').children) b.classList.toggle('on', (b as HTMLElement).dataset.u === repo.state.units);
  for (const b of byId('pmode').children) b.classList.toggle('on', (repo.state.prevMode || 'same') === (b as HTMLElement).dataset.p);
  paint('tab-more:end', <ExportImportCard />);
}

// ---------- backup ----------
const backupJson = () => {
  const s = repo.state;
  return JSON.stringify({
    app: 'liftlog',
    v: 3,
    units: s.units,
    days: s.days,
    routines: repo.routines(),
    profile: s.profile || null,
    features: s.feat || {},
    status: s.status || [],
  });
};
function replaceAllDays(days: AppState['days']) {
  void repo.replaceDays(days);
  renderAll();
  grid();
}

/** Ten weeks of random sample workouts (demo only). */
function sampleDays() {
  const days: Record<string, DayLog> = {};
  const plan: [string, number, number][][] = [
    [
      ['Barbell Bench Press - Medium Grip', 155, 2.5],
      ['Bent Over Barbell Row', 135, 2.5],
      ['Standing Military Press', 95, 1.2],
      ['Dumbbell Bicep Curl', 30, 0.4],
    ],
    [
      ['Barbell Squat', 205, 5],
      ['Romanian Deadlift', 165, 3],
      ['Leg Press', 320, 8],
      ['Barbell Seated Calf Raise', 90, 2],
    ],
    [
      ['Barbell Deadlift', 255, 5],
      ['Pullups', 0, 0],
      ['Dips - Triceps Version', 0, 0],
      ['Side Lateral Raise', 15, 0.3],
    ],
  ];
  let i = 0;
  const start = new Date();
  start.setDate(start.getDate() - 70);
  for (let k = 0; k < 70; k++) {
    const d = new Date(start);
    d.setDate(d.getDate() + k);
    const dow = d.getDay();
    if (![1, 3, 5, 6].includes(dow) || Math.random() < 0.12) continue;
    const wk = k / 7;
    const p = plan[i++ % 3];
    const sets = [];
    for (const [n, b, inc] of p) {
      const w = Math.round((b + inc * wk * (0.8 + Math.random() * 0.4)) / 2.5) * 2.5;
      for (let s = 0; s < 3; s++)
        sets.push({ id: uid(), ex: n, w, r: b ? Math.max(3, 8 - s - (Math.random() < 0.3 ? 1 : 0)) : 8 + Math.round(wk / 2) - s, t: d.getTime() + s });
    }
    days[toYmd(d)] = { sets, rt: '' };
  }
  return days;
}

export function initSettings() {
  byId('sgoal').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-g]');
    if (b) setStatus({ goal: b.dataset.g as StatusEntry['goal'] });
  });
  byId('tab-more').addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const b = t.closest<HTMLElement>('[data-sf]');
    if (b) return setStatus({ [b.dataset.sf!]: b.getAttribute('aria-checked') !== 'true' });
    const x = t.closest<HTMLElement>('[data-sx]');
    if (x) {
      void repo.saveStatus((repo.state.status || []).filter(s => s.d !== x.dataset.sx));
      renderStatus();
    }
  });
  byId('feats').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-f]');
    if (!b) return;
    const k = b.dataset.f!;
    void repo.toggleFeature(k);
    applyFeatures();
    renderFeatures();
    if (k === 'rest' && !isOn('rest')) stopRest();
    if (k === 'session' && !isOn('session')) void setWakeLock(false);
    toast(FEATURES.find(f => f.key === k)!.name + (isOn(k) ? ' on' : ' off'));
  });
  byId('pmode').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    void repo.savePreferences({ prevMode: b.dataset.p as 'same' | 'any' });
    renderSettings();
  });
  byId('units').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    void repo.savePreferences({ units: b.dataset.u as AppState['units'] });
    render(); // .u labels
    renderSettings();
    renderProfile();
  });
  byId('exp').addEventListener('click', async () => {
    if (!downloadsAvailable()) return toast('Download not available here; use Copy');
    try {
      await saveFile('liftlog-backup-' + toYmd(new Date()) + '.json', backupJson());
    } catch {
      toast('Download cancelled');
    }
  });
  byId('cpy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(backupJson());
      toast('Backup copied');
    } catch {
      input('imp').value = backupJson();
      toast('Copy blocked: backup is in the box below');
    }
  });
  byId('impBtn').addEventListener('click', () => {
    try {
      const v = JSON.parse(input('imp').value);
      if (!v.days) throw 0;
      ask('Replace everything with this backup?', () => {
        if (v.units) repo.setUnitsUnsaved(v.units);
        if (v.routines) void repo.saveRoutines(v.routines);
        if (v.profile) void repo.saveProfile(v.profile);
        if (v.features) {
          repo.setFeaturesUnsaved(v.features);
          applyFeatures();
        }
        if (v.status) repo.setStatusUnsaved(v.status);
        replaceAllDays(v.days);
        input('imp').value = '';
        toast('Backup restored');
      });
    } catch {
      toast('That doesn’t look like a backup');
    }
  });
  byId('wipe').addEventListener('click', () =>
    ask('Delete every logged set?', () => {
      replaceAllDays({});
      toast('Cleared');
    }),
  );
  byId('demo').addEventListener('click', () =>
    ask('Replace your log with 10 weeks of sample workouts?', () => {
      replaceAllDays(sampleDays());
      toast('Sample data loaded');
    }),
  );
  initExportImport();
}
