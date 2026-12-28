/** Log screen: month grid, day navigation, single-set add, and the day's logged sets (edit, copy, paste, clear). */
import { monthCells, weekStreak } from '../../domain/calendar';
import { parseYmd, toYmd } from '../../domain/dates';
import { EXERCISE_BY_NAME, LIBRARY, groupLabel } from '../../domain/muscles';
import { estimateOneRm, parseRir } from '../../domain/oneRm';
import { exerciseHistory, KIND_LABEL, KIND_NAME, recentExercises, setKind, uid, withKind } from '../../domain/sets';
import type { LoggedSet, SetKind } from '../../domain/types';
import { ask, toast } from '../app/frame';
import { daylogPlace } from '../app/markup';
import { byId, input, isOn, paint, repo, setText, todayYmd, ui } from '../app/store';
import { fmt, longDay, monthDay, rirLabel, shortDay } from '../format';
import { switchTab } from '../render';
import { renderRoutine } from './routine';

const e1 = (s: Pick<LoggedSet, 'w' | 'r' | 'rir'>) => estimateOneRm(s.w, s.r, s.rir);
const daySets = () => (repo.state.days[ui.day] ? repo.state.days[ui.day].sets : []);

// ---------- month grid ----------
export function grid() {
  const state = repo.state;
  const y = ui.monthView.getFullYear(),
    m = ui.monthView.getMonth();
  setText('mlabel', ui.monthView.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
  const today = todayYmd();
  const { leadingBlanks, cells, daysWithSets } = monthCells(state.days, y, m);
  paint(
    'grid',
    <>
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
        <div className="dow" key={'w' + i}>
          {d}
        </div>
      ))}
      {Array.from({ length: leadingBlanks }, (_, i) => (
        <div className="pad" key={'p' + i}></div>
      ))}
      {cells.map(c => (
        <div
          key={c.d}
          data-d={c.d}
          role="button"
          tabIndex={0}
          className={`${c.level ? 'l' + c.level : ''} ${c.d === today ? 'today' : ''} ${c.d === ui.day && c.d !== today ? 'sel' : ''}`}
          title={`${c.d}: ${c.sets} sets ${c.rt}`}
        >
          {c.rt ? (
            <>
              {String(c.day)}
              <small style={{ display: 'block', fontSize: '10px', lineHeight: '1', opacity: '.85' }}>{c.rt.slice(0, 5)}</small>
            </>
          ) : (
            String(c.day)
          )}
        </div>
      ))}
    </>,
  );
  setText('sDays', String(daysWithSets));
  setText('sTotal', String(Object.keys(state.days).length));
  setText('sStreak', String(weekStreak(state.days, Date.now())));
}

// ---------- day navigation ----------
export function goDay(d: string) {
  ui.day = d;
  input('day').value = d;
  ui.activeRoutine = null;
  ui.editingSet = null;
  const td = todayYmd();
  byId('pastbar').hidden = d === td;
  setText('pastt', (d < td ? 'Editing ' : 'Planning ') + shortDay(d));
  const p = parseYmd(d);
  if (p.getMonth() !== ui.monthView.getMonth() || p.getFullYear() !== ui.monthView.getFullYear()) ui.monthView = new Date(p.getFullYear(), p.getMonth(), 1);
  daylogPlace.afterPastbar = d !== td;
  renderLog();
  renderRoutine();
  grid();
}
export function openDay(d: string) {
  if (ui.tab !== 'log') switchTab('log');
  goDay(d);
  byId('tab-log').scrollIntoView({ behavior: 'smooth' });
}

// ---------- exercise search and single-set add ----------
const EQUIPMENT = ['all', 'barbell', 'dumbbell', 'machine', 'cable', 'body only', 'kettlebells', 'bands', 'other'];
const POPULAR = [
  'Barbell Bench Press - Medium Grip',
  'Barbell Squat',
  'Barbell Deadlift',
  'Standing Military Press',
  'Pullups',
  'Bent Over Barbell Row',
  'Dumbbell Bicep Curl',
  'Leg Press',
];
type Listed = { name: string; equipment: string; primary?: string[] };

export function search() {
  const raw = input('q').value.trim();
  const t = raw.toLowerCase();
  const f = ui.equipmentFilter;
  let list: Listed[];
  if (!t) {
    const r = recentExercises(repo.state.days)
      .filter(n => f === 'all' || (EXERCISE_BY_NAME[n] && EXERCISE_BY_NAME[n].equipment === f))
      .slice(0, 12);
    list = r.map(n => EXERCISE_BY_NAME[n] || { name: n, equipment: 'custom' });
    if (!list.length)
      list = LIBRARY.filter(e => f === 'all' || e.equipment === f)
        .filter(e => POPULAR.includes(e.name) || f !== 'all')
        .slice(0, 12);
  } else {
    const words = t.split(/\s+/);
    const found = LIBRARY.filter(e => (f === 'all' || e.equipment === f) && words.every(w => e.nameLower.includes(w)));
    found.sort((a, b) => (a.nameLower.startsWith(t) ? 0 : 1) - (b.nameLower.startsWith(t) ? 0 : 1) || a.name.length - b.name.length);
    list = found.slice(0, 40);
  }
  paint(
    'results',
    <>
      {t && !list.length ? (
        <div className="mute" style={{ padding: '6px 4px' }}>
          No match in the library.
        </div>
      ) : null}
      {t ? null : (
        <div className="mute" style={{ padding: '4px' }}>
          {recentExercises(repo.state.days).length ? 'Recent' : 'Popular'}
        </div>
      )}
      {list.map(e => (
        <button data-n={e.name} key={e.name}>
          <span>{e.name}</span>
          <small>{e.equipment + (e.primary && e.primary[0] ? ' · ' + groupLabel(e.primary[0]).toLowerCase() : '')}</small>
        </button>
      ))}
      {t && !EXERCISE_BY_NAME[raw] ? (
        <button data-n={raw} data-c="1">
          <span>{`Add “${raw}” as custom`}</span>
          <small>no muscle tags</small>
        </button>
      ) : null}
    </>,
  );
}

const RIR_OPTIONS: [string, string][] = [
  ['', 'RIR?'],
  ['0', '0 · failure'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['4', '4'],
  ['5', '5+'],
];
/** RIR select for the add form (#rq) and the inline editor (#eq). */
export const RirOptions = ({ value, id }: { value: number | null | undefined; id: string }) => (
  <select id={id} aria-label="Reps in reserve" style={{ padding: '10px 6px' }} defaultValue={String(value ?? '')}>
    {RIR_OPTIONS.map(([k, l]) => (
      <option value={k} key={k}>
        {l}
      </option>
    ))}
  </select>
);

export function pick(n: string) {
  ui.picked = n;
  byId('picked').hidden = false;
  byId('results').hidden = true;
  byId('eqf').hidden = true;
  byId('q').hidden = true;
  setText('pname', n);
  const x = EXERCISE_BY_NAME[n];
  setText(
    'pmus',
    x ? x.primary.map(groupLabel).join(', ') + (x.secondary.length ? ' · also ' + x.secondary.map(groupLabel).join(', ') : '') : 'Custom exercise',
  );
  const h = exerciseHistory(repo.state.days)[n] || [];
  if (h.length) {
    const lastD = h[h.length - 1].d;
    const ls = h.filter(s => s.d === lastD);
    setText('last', 'Last time (' + monthDay(lastD) + '): ' + ls.map(s => fmt(s.w) + '×' + s.r).join(', '));
    input('w').value = String(ls[ls.length - 1].w);
    input('r').value = String(ls[ls.length - 1].r);
  } else {
    setText('last', 'First time logging this one.');
    input('w').value = '';
    input('r').value = '';
  }
  const today = h.filter(s => s.d === ui.day);
  paint('rqw', <RirOptions value={today.length ? today[today.length - 1].rir : null} id="rq" />);
  byId('w').focus();
}

function addSingleSet() {
  const kind = (isOn('types') ? byId('stypes').querySelector<HTMLElement>('.on')?.dataset.t || 'n' : 'n') as SetKind;
  const w = parseFloat(input('w').value),
    r = parseInt(input('r').value, 10),
    rir = isOn('rir') ? parseRir(input('rq').value) : null;
  if (!ui.picked || !(w >= 0) || !(r > 0)) return toast('Enter weight and reps');
  const prev = exerciseHistory(repo.state.days)[ui.picked] || [];
  const best = Math.max(0, ...prev.map(e1));
  const sets = daySets().slice();
  sets.push(withKind({ id: uid(), ex: ui.picked, w, r, rir, t: Date.now() }, kind));
  void repo.setDaySets(ui.day, sets);
  if (kind !== 'n') for (const x of byId('stypes').children) x.classList.toggle('on', (x as HTMLElement).dataset.t === 'n');
  toast(kind === 'w' ? 'Warmup added' : prev.length && estimateOneRm(w, r, rir) > best ? 'New PR! Est. 1RM ' + fmt(estimateOneRm(w, r, rir)) : 'Set added');
  renderLog();
  grid();
}

/** Routine pick mode: choose an exercise to add (i null) or to swap in for item i. */
export function setPickMode(m: { i: number | null } | null) {
  ui.pickMode = m;
  byId('pm').hidden = !m;
  byId('addh').hidden = !!m;
  if (m) {
    const rt = repo.routines()[ui.activeRoutine!];
    setText('pmt', m.i == null ? 'Pick an exercise to add to ' + rt.name : 'Pick a replacement for ' + rt.items[m.i].ex);
    input('q').value = '';
    search();
    byId('rcard').nextElementSibling!.scrollIntoView({ behavior: 'smooth' });
    byId('q').focus();
  }
}

// ---------- the day's log ----------
function ClipButton({ inline }: { inline?: boolean }) {
  const clip = repo.getClipboard();
  if (!clip || clip.from === ui.day) return null;
  const b = <button data-paste="1">{`Paste ${shortDay(clip.from)} (${clip.sets.length} sets)`}</button>;
  return inline ? (
    b
  ) : (
    <div className="chips" style={{ marginTop: '10px' }}>
      {b}
    </div>
  );
}

function SetChip({ s, pr }: { s: LoggedSet; pr: boolean }) {
  if (s.id === ui.editingSet)
    return (
      <span className="set" style={{ padding: '6px', gap: '6px' }}>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          id="ew"
          defaultValue={String(s.w)}
          style={{ width: '84px', padding: '6px 8px' }}
          aria-label="Weight"
        />
        {' × '}
        <input type="number" inputMode="numeric" id="er" defaultValue={String(s.r)} style={{ width: '56px', padding: '6px 8px' }} aria-label="Reps" />
        <RirOptions value={s.rir} id="eq" />
        <select id="et" aria-label="Set type" style={{ padding: '6px 4px' }} defaultValue={setKind(s)}>
          {(['n', 'w', 'd', 'f'] as SetKind[]).map(x => (
            <option value={x} key={x}>
              {KIND_NAME[x]}
            </option>
          ))}
        </select>
        <button data-save={s.id} className="pri" style={{ minWidth: '52px', padding: '0 10px' }}>
          Save
        </button>
        <button data-del={s.id} aria-label="Delete set">
          ✕
        </button>
      </span>
    );
  const k = setKind(s);
  return (
    <span className={`set ${s.wu ? 'wu' : ''}`}>
      {k !== 'n' ? <span className="wtag">{KIND_LABEL[k]}</span> : null}
      <button data-ed={s.id} style={{ background: 'none', color: 'inherit', padding: '0 4px 0 0', fontWeight: '500', minWidth: '0' }}>
        {fmt(s.w) + ' × ' + s.r}
        {s.rir != null ? (
          <span className="rq" style={{ color: 'var(--mute)', fontWeight: '400' }}>
            {' @' + rirLabel(s.rir)}
          </span>
        ) : null}
      </button>
      {pr ? <span className="pr">PR</span> : null}
      <button data-del={s.id} aria-label="Delete set">
        ✕
      </button>
    </span>
  );
}

export function renderLog() {
  const state = repo.state;
  const sets = daySets();
  const h = exerciseHistory(state.days);
  const groups: Record<string, LoggedSet[]> = {};
  for (const s of sets) (groups[s.ex] = groups[s.ex] || []).push(s);
  const d = longDay(ui.day);
  if (!sets.length)
    return paint(
      'daylog',
      <div className="card">
        <div className="mute">{`${d}: nothing logged yet.`}</div>
        <ClipButton />
      </div>,
    );
  let vol = 0;
  const cards = Object.entries(groups).map(([n, ss]) => {
    const before = (h[n] || []).filter(s => s.d < ui.day);
    let best = Math.max(0, ...before.map(e1));
    const chips = ss.map(s => {
      if (!s.wu) vol += s.w * s.r;
      const pr = !s.wu && !!before.length && e1(s) > best;
      if (!s.wu && e1(s) > best) best = e1(s);
      return <SetChip s={s} pr={pr} key={s.id} />;
    });
    return (
      <div className="card ex" key={n}>
        <h3>
          <span className="exl" data-exname={n}>
            {n}
          </span>
        </h3>
        <div className="sets">{chips}</div>
      </div>
    );
  });
  const cur = state.days[ui.day].rt || '';
  const opts = ['', ...repo.routines().map(r => r.name)];
  if (cur && !opts.includes(cur)) opts.push(cur);
  const working = sets.filter(x => !x.wu).length,
    warm = sets.filter(x => x.wu).length;
  const note = state.days[ui.day].note;
  paint(
    'daylog',
    <>
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <b>{d}</b>
          <div className="mute">{`${working + (working === 1 ? ' set' : ' sets')}${warm ? ` + ${warm} warmup` : ''} · ${fmt(vol)} ${state.units} total volume · tap a set to edit`}</div>
        </div>
        <select id="drt" aria-label="Day type" style={{ width: 'auto' }} defaultValue={cur}>
          {opts.map(o => (
            <option value={o} key={o}>
              {o ? o + ' day' : 'No routine'}
            </option>
          ))}
        </select>
        <div className="chips" style={{ width: '100%' }}>
          <button data-copy="1">Copy day</button>
          <ClipButton inline />
          <button data-clear="1" style={{ color: 'var(--acc)' }}>
            Clear day
          </button>
        </div>
      </div>
      {note ? (
        <div className="card">
          <b>Session note</b>
          <p style={{ margin: '4px 0 0' }}>{note}</p>
        </div>
      ) : null}
      {cards}
    </>,
  );
}

function paste() {
  const clip = repo.getClipboard()!;
  const now = Date.now();
  const add = clip.sets.map((s, i) => withKind({ id: uid(), ex: s.ex, w: s.w, r: s.r, rir: s.rir ?? null, t: now + i }, setKind(s)));
  void repo.setDaySets(ui.day, daySets().concat(add), (repo.state.days[ui.day] && repo.state.days[ui.day].rt) || clip.rt || '');
  ui.activeRoutine = null;
  renderLog();
  renderRoutine();
  grid();
  toast('Pasted ' + add.length + ' sets');
}

function onDayLogClick(e: Event) {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const state = repo.state;
  const ds = b.dataset;
  if (ds.copy) {
    const dd = state.days[ui.day];
    repo.setClipboard({ from: ui.day, rt: dd.rt || '', sets: dd.sets.map(s => withKind({ ex: s.ex, w: s.w, r: s.r, rir: s.rir ?? null }, setKind(s))) });
    return toast('Copied ' + repo.getClipboard()!.sets.length + ' sets. Open another day to paste');
  }
  if (ds.paste) {
    const has = state.days[ui.day] && state.days[ui.day].sets.length;
    const clip = repo.getClipboard()!;
    if (has)
      ask(`Add ${clip.sets.length} sets from ${shortDay(clip.from)} to ${shortDay(ui.day)}? Its ${state.days[ui.day].sets.length} existing sets stay.`, paste);
    else paste();
    return;
  }
  if (ds.clear) {
    const n = state.days[ui.day].sets.length,
      dn = shortDay(ui.day),
      dd = ui.day;
    ask(`Clear ${dn}? This removes all ${n} sets.`, () =>
      ask(
        `Are you sure? ${n} sets from ${dn} will be deleted and can't be recovered.`,
        () => {
          void repo.setDaySets(dd, []);
          ui.editingSet = null;
          ui.activeRoutine = null;
          renderLog();
          renderRoutine();
          grid();
          toast(dn + ' cleared');
        },
        'Delete ' + n + ' sets',
      ),
    );
    return;
  }
  if (ds.ed) {
    ui.editingSet = ds.ed;
    renderLog();
    const w = input('ew');
    if (w) {
      w.focus();
      w.select();
    }
    return;
  }
  if (ds.save) {
    const w = parseFloat(input('ew').value),
      r = parseInt(input('er').value, 10),
      rir = parseRir(input('eq').value);
    if (!(w >= 0) || !(r > 0)) return toast('Enter weight and reps');
    const kind = input('et').value as SetKind;
    const sets = state.days[ui.day].sets.map(s =>
      s.id === ds.save ? withKind({ ...s, w, r, rir: isOn('rir') ? rir : s.rir }, isOn('types') ? kind : setKind(s)) : s,
    );
    ui.editingSet = null;
    void repo.setDaySets(ui.day, sets);
    toast('Set updated');
    renderLog();
    renderRoutine();
    grid();
    return;
  }
  if (ds.del)
    ask('Delete this set?', () => {
      const sets = state.days[ui.day].sets.filter(s => s.id !== ds.del);
      ui.editingSet = null;
      void repo.setDaySets(ui.day, sets);
      renderLog();
      renderRoutine();
      grid();
    });
}

const on = (id: string, type: string, fn: (e: Event) => void) => byId(id).addEventListener(type, fn);

export function initLog() {
  on('mprev', 'click', () => {
    ui.monthView.setMonth(ui.monthView.getMonth() - 1);
    grid();
  });
  on('mnext', 'click', () => {
    ui.monthView.setMonth(ui.monthView.getMonth() + 1);
    grid();
  });
  on('mtoday', 'click', () => {
    const n = new Date();
    ui.monthView = new Date(n.getFullYear(), n.getMonth(), 1);
    goDay(toYmd(n));
  });
  input('day').value = ui.day;
  on('day', 'change', () => goDay(input('day').value || todayYmd()));
  on('dprev', 'click', () => {
    const p = parseYmd(ui.day);
    p.setDate(p.getDate() - 1);
    goDay(toYmd(p));
  });
  on('dnext', 'click', () => {
    const p = parseYmd(ui.day);
    p.setDate(p.getDate() + 1);
    goDay(toYmd(p));
  });
  on('pastx', 'click', () => goDay(todayYmd()));
  on('grid', 'click', e => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
    if (c) openDay(c.dataset.d!);
  });
  on('grid', 'keydown', e => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
    const k = (e as KeyboardEvent).key;
    if (c && (k === 'Enter' || k === ' ')) {
      e.preventDefault();
      openDay(c.dataset.d!);
    }
  });
  on('todayBtn', 'click', () => goDay(todayYmd()));
  paint(
    'eqf',
    EQUIPMENT.map(e => (
      <button data-e={e} className={e === 'all' ? 'on' : ''} key={e}>
        {e === 'all' ? 'All' : e === 'body only' ? 'Bodyweight' : e[0].toUpperCase() + e.slice(1)}
      </button>
    )),
  );
  on('eqf', 'click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    ui.equipmentFilter = b.dataset.e!;
    for (const x of byId('eqf').children) x.classList.toggle('on', x === b);
    search();
  });
  on('q', 'input', search);
  on('stypes', 'click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    for (const x of byId('stypes').children) x.classList.toggle('on', x === b);
  });
  on('pmx', 'click', () => setPickMode(null));
  on('results', 'click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (ui.pickMode) {
      const rs = structuredClone(repo.routines());
      const items = rs[ui.activeRoutine!].items;
      const n = b.dataset.n!;
      if (ui.pickMode.i == null) items.push({ ex: n, sets: 2, w: '', r: '', note: '' });
      else {
        items[ui.pickMode.i].ex = n;
        items[ui.pickMode.i].note = '';
      }
      const msg = ui.pickMode.i != null ? 'Swapped' : 'Added to routine';
      void repo.saveRoutines(rs);
      setPickMode(null);
      input('q').value = '';
      search();
      renderRoutine();
      toast(msg);
      byId('rcard').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    pick(b.dataset.n!);
  });
  on('unpick', 'click', () => {
    ui.picked = null;
    byId('picked').hidden = true;
    byId('results').hidden = false;
    byId('eqf').hidden = false;
    byId('q').hidden = false;
    input('q').value = '';
    search();
    byId('q').focus();
  });
  on('add', 'click', addSingleSet);
  on('r', 'keydown', e => {
    if ((e as KeyboardEvent).key === 'Enter') byId('add').click();
  });
  on('tab-log', 'click', e => {
    if ((e.target as HTMLElement).closest('#daylog')) onDayLogClick(e);
  });
  on('tab-log', 'keydown', e => {
    if (!(e.target as HTMLElement).closest('#daylog')) return;
    const id = (e.target as HTMLElement).id;
    const k = (e as KeyboardEvent).key;
    if (k === 'Enter' && (id === 'ew' || id === 'er')) byId('daylog').querySelector<HTMLElement>('[data-save]')!.click();
    if (k === 'Escape') {
      ui.editingSet = null;
      renderLog();
    }
  });
  on('tab-log', 'change', e => {
    const t = e.target as HTMLSelectElement;
    if (t.id !== 'drt') return;
    const v = t.value;
    void repo.setDayTag(ui.day, v);
    ui.activeRoutine = null;
    renderRoutine();
    grid();
    toast(v ? 'Marked as ' + v + ' day' : 'Routine tag removed');
  });
}
