/** Settings tab: status context, feature switches, previous-column mode, units, backup/restore, sample data. */
import { html } from 'lit-html';
import { toYmd } from '../../domain/dates';
import { GOAL_NAMES, GOALS, statusAt } from '../../domain/status';
import { uid } from '../../domain/sets';
import type { AppState, DayLog, StatusEntry } from '../../domain/types';
import { downloadsAvailable, saveFile } from '../../platform/downloads';
import { setWakeLock } from '../../platform/wakeLock';
import { FEATURE_DEPENDS_ON, FEATURES } from '../../state/features';
import { $, ask, isOn, input, paint, store, toast } from '../app';
import { featureToggle } from '../components/Toggle';
import { monthDay } from '../format';
import { renderAll, applyFeatures } from '../render';
import { stopRest } from '../restTimer';
import { grid } from './log';
import { renderProfile } from './rank';

// ---------- status ----------
function renderStatus() {
  const cur = statusAt(store.state.status, toYmd(new Date()));
  if (!input('sdate').value) input('sdate').value = toYmd(new Date());
  paint(
    $('sgoal'),
    GOALS.map(([k, l]) => html`<button data-g=${k} class=${cur.goal === k ? 'on' : ''}>${l}</button>`),
  );
  for (const b of document.querySelectorAll<HTMLElement>('[data-sf]')) b.setAttribute('aria-checked', String(!!cur[b.dataset.sf as 'vac' | 'fast']));
  const recent = (store.state.status || [])
    .slice()
    .sort((a, b) => (a.d < b.d ? 1 : -1))
    .slice(0, 6);
  paint(
    $('shist'),
    recent.length
      ? html`${recent.map((e, i) => html`${`${i ? ' · ' : 'History: '}${monthDay(e.d)}: ${GOAL_NAMES[e.goal]}${e.vac ? ', vacation' : ''}${e.fast ? ', fasting' : ''} `}<button data-sx=${e.d} style="min-height:28px;padding:0 8px;font-size:12px" aria-label="Remove this entry">✕</button>`)}`
      : '',
  );
}
/** Dated change: applies from the chosen date, inheriting whatever was in effect then. */
function setStatus(patch: Partial<StatusEntry>) {
  const d = input('sdate').value || toYmd(new Date());
  const base: Partial<StatusEntry> = { ...statusAt(store.state.status, d) } as Partial<StatusEntry>;
  delete base.d;
  const entry = { ...base, ...patch, d } as StatusEntry;
  store.setStatusList((store.state.status || []).filter(x => x.d !== d).concat(entry));
  renderStatus();
  toast('Status updated from ' + monthDay(d));
}

// ---------- features ----------
function renderFeatures() {
  paint(
    $('feats'),
    FEATURES.map(({ key, name, description }) => {
      const parent = FEATURE_DEPENDS_ON[key];
      const off = !!parent && !isOn(parent);
      return html`<div class="feat" style=${off ? 'opacity:.45' : ''}><div><b>${name}</b><p>${description + (off ? ` Needs ${FEATURES.find(f => f.key === parent)!.name} on.` : '')}</p></div>${featureToggle({ key, label: name, checked: isOn(key), disabled: off })}</div>`;
    }),
  );
}

export function renderSettings() {
  renderFeatures();
  renderStatus();
  for (const b of $('units').children) b.classList.toggle('on', (b as HTMLElement).dataset.u === store.state.units);
  for (const b of $('pmode').children) b.classList.toggle('on', (store.state.prevMode || 'same') === (b as HTMLElement).dataset.p);
}

// ---------- backup ----------
const backupJson = () => {
  const state = store.state;
  return JSON.stringify({
    app: 'liftlog',
    v: 3,
    units: state.units,
    days: state.days,
    routines: store.routines(),
    profile: state.profile || null,
    features: state.feat || {},
    status: state.status || [],
  });
};
function replaceAllDays(days: AppState['days']) {
  store.replaceDays(days);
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
  $('sgoal').onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-g]');
    if (b) setStatus({ goal: b.dataset.g as StatusEntry['goal'] });
  };
  $('tab-more').addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const b = t.closest<HTMLElement>('[data-sf]');
    if (b) return setStatus({ [b.dataset.sf!]: b.getAttribute('aria-checked') !== 'true' });
    const x = t.closest<HTMLElement>('[data-sx]');
    if (x) {
      store.setStatusList((store.state.status || []).filter(s => s.d !== x.dataset.sx));
      renderStatus();
    }
  });
  $('feats').onclick = e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-f]');
    if (!b) return;
    const k = b.dataset.f!;
    store.toggleFeature(k);
    applyFeatures();
    renderFeatures();
    if (k === 'rest' && !isOn('rest')) stopRest();
    if (k === 'session' && !isOn('session')) setWakeLock(false);
    toast(FEATURES.find(f => f.key === k)!.name + (isOn(k) ? ' on' : ' off'));
  };
  $('pmode').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    store.setPrevMode(b.dataset.p as 'same' | 'any');
    renderSettings();
  };
  $('units').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    store.setUnits(b.dataset.u as AppState['units']);
    for (const u of document.querySelectorAll('.u')) u.textContent = store.state.units;
    renderSettings();
    renderProfile();
  };
  $('exp').onclick = async () => {
    if (!downloadsAvailable()) return toast('Download not available here; use Copy');
    try {
      await saveFile('liftlog-backup-' + toYmd(new Date()) + '.json', backupJson());
    } catch {
      toast('Download cancelled');
    }
  };
  $('cpy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(backupJson());
      toast('Backup copied');
    } catch {
      input('imp').value = backupJson();
      toast('Copy blocked: backup is in the box below');
    }
  };
  $('impBtn').onclick = () => {
    try {
      const v = JSON.parse(input('imp').value);
      if (!v.days) throw 0;
      ask('Replace everything with this backup?', () => {
        if (v.units) store.setUnitsFromBackup(v.units);
        if (v.routines) store.saveRoutines(v.routines);
        if (v.profile) store.saveProfile(v.profile);
        if (v.features) {
          store.setFeatures(v.features);
          applyFeatures();
        }
        if (v.status) store.setStatusFromBackup(v.status);
        replaceAllDays(v.days);
        input('imp').value = '';
        toast('Backup restored');
      });
    } catch {
      toast('That doesn’t look like a backup');
    }
  };
  $('wipe').onclick = () =>
    ask('Delete every logged set?', () => {
      replaceAllDays({});
      toast('Cleared');
    });
  $('demo').onclick = () =>
    ask('Replace your log with 10 weeks of sample workouts?', () => {
      replaceAllDays(sampleDays());
      toast('Sample data loaded');
    });
}
