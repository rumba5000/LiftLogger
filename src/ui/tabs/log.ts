/** Log tab: month grid, day navigation, single-set add, and the day's logged sets (edit, copy, paste, clear). */
import { html } from 'lit-html';
import { monthCells, weekStreak } from '../../domain/calendar';
import { parseYmd, toYmd } from '../../domain/dates';
import { EXERCISE_BY_NAME, LIBRARY, groupLabel } from '../../domain/muscles';
import { estimateOneRm, parseRir } from '../../domain/oneRm';
import { exerciseHistory, KIND_LABEL, KIND_NAME, recentExercises, setKind, uid, withKind } from '../../domain/sets';
import type { LoggedSet, SetKind } from '../../domain/types';
import { $, ask, isOn, input, paint, store, toast, todayYmd, ui } from '../app';
import { fmt, longDay, monthDay, rirLabel, shortDay } from '../format';
import { renderRoutine } from './routine';
import { switchTab } from '../render';

const e1 = (s: Pick<LoggedSet, 'w' | 'r' | 'rir'>) => estimateOneRm(s.w, s.r, s.rir);
const daySets = () => (store.state.days[ui.day] ? store.state.days[ui.day].sets : []);

// ---------- month grid ----------
export function grid() {
  const state = store.state;
  const y = ui.monthView.getFullYear(),
    m = ui.monthView.getMonth();
  $('mlabel').textContent = ui.monthView.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const today = todayYmd();
  const { leadingBlanks, cells, daysWithSets } = monthCells(state.days, y, m);
  paint(
    $('grid'),
    html`${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => html`<div class="dow">${d}</div>`)}${Array.from({ length: leadingBlanks }, () => html`<div class="pad"></div>`)}${cells.map(
      c =>
        html`<div data-d=${c.d} role="button" tabindex="0" class=${`${c.level ? 'l' + c.level : ''} ${c.d === today ? 'today' : ''} ${c.d === ui.day && c.d !== today ? 'sel' : ''}`} title=${`${c.d}: ${c.sets} sets ${c.rt}`}>${c.rt ? html`${c.day}<small style="display:block;font-size:10px;line-height:1;opacity:.85">${c.rt.slice(0, 5)}</small>` : c.day}</div>`,
    )}`,
  );
  $('sDays').textContent = String(daysWithSets);
  $('sTotal').textContent = String(Object.keys(state.days).length);
  $('sStreak').textContent = String(weekStreak(state.days, Date.now()));
}

// ---------- day navigation ----------
export function goDay(d: string) {
  ui.day = d;
  input('day').value = d;
  ui.activeRoutine = null;
  ui.editingSet = null;
  const td = todayYmd();
  $('pastbar').hidden = d === td;
  $('pastt').textContent = (d < td ? 'Editing ' : 'Planning ') + shortDay(d);
  const p = parseYmd(d);
  if (p.getMonth() !== ui.monthView.getMonth() || p.getFullYear() !== ui.monthView.getFullYear()) ui.monthView = new Date(p.getFullYear(), p.getMonth(), 1);
  const dl = $('daylog');
  if (d !== td) $('pastbar').after(dl);
  else $('tab-log').append(dl);
  renderLog();
  renderRoutine();
  grid();
}
export function openDay(d: string) {
  if (ui.tab !== 'log') switchTab('log');
  goDay(d);
  $('tab-log').scrollIntoView({ behavior: 'smooth' });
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
type Listed = { name: string; equipment: string; primary?: string[]; nameLower?: string };

export function search() {
  const raw = input('q').value.trim();
  const t = raw.toLowerCase();
  const f = ui.equipmentFilter;
  let list: Listed[];
  if (!t) {
    const r = recentExercises(store.state.days)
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
  const rows = list.map(
    e =>
      html`<button data-n=${e.name}><span>${e.name}</span><small>${e.equipment + (e.primary && e.primary[0] ? ' · ' + groupLabel(e.primary[0]).toLowerCase() : '')}</small></button>`,
  );
  const custom =
    t && !EXERCISE_BY_NAME[raw] ? html`<button data-n=${raw} data-c="1"><span>${`Add “${raw}” as custom`}</span><small>no muscle tags</small></button>` : '';
  const head = t ? '' : html`<div class="mute" style="padding:4px">${recentExercises(store.state.days).length ? 'Recent' : 'Popular'}</div>`;
  const none = t && !list.length ? html`<div class="mute" style="padding:6px 4px">No match in the library.</div>` : '';
  paint($('results'), html`${none}${head}${rows}${custom}`);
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
export const rirOptions = (value: number | null | undefined, id: string) =>
  html`<select id=${id} aria-label="Reps in reserve" style="padding:10px 6px">${RIR_OPTIONS.map(([k, l]) => html`<option value=${k} ?selected=${String(value ?? '') === k}>${l}</option>`)}</select>`;

export function pick(n: string) {
  ui.picked = n;
  $('picked').hidden = false;
  $('results').hidden = true;
  $('eqf').hidden = true;
  $('q').hidden = true;
  $('pname').textContent = n;
  const x = EXERCISE_BY_NAME[n];
  $('pmus').textContent = x
    ? x.primary.map(groupLabel).join(', ') + (x.secondary.length ? ' · also ' + x.secondary.map(groupLabel).join(', ') : '')
    : 'Custom exercise';
  const h = exerciseHistory(store.state.days)[n] || [];
  if (h.length) {
    const lastD = h[h.length - 1].d;
    const ls = h.filter(s => s.d === lastD);
    $('last').textContent = 'Last time (' + monthDay(lastD) + '): ' + ls.map(s => fmt(s.w) + '×' + s.r).join(', ');
    input('w').value = String(ls[ls.length - 1].w);
    input('r').value = String(ls[ls.length - 1].r);
  } else {
    $('last').textContent = 'First time logging this one.';
    input('w').value = '';
    input('r').value = '';
  }
  const today = h.filter(s => s.d === ui.day);
  paint($('rqw'), rirOptions(today.length ? today[today.length - 1].rir : null, 'rq'));
  $('w').focus();
}

function addSingleSet() {
  const kind = (isOn('types') ? $('stypes').querySelector<HTMLElement>('.on')?.dataset.t || 'n' : 'n') as SetKind;
  const w = parseFloat(input('w').value),
    r = parseInt(input('r').value, 10),
    rir = isOn('rir') ? parseRir(input('rq').value) : null;
  if (!ui.picked || !(w >= 0) || !(r > 0)) return toast('Enter weight and reps');
  const prev = exerciseHistory(store.state.days)[ui.picked] || [];
  const best = Math.max(0, ...prev.map(e1));
  const sets = daySets().slice();
  sets.push(withKind({ id: uid(), ex: ui.picked, w, r, rir, t: Date.now() }, kind));
  store.setDay(ui.day, sets);
  if (kind !== 'n') for (const x of $('stypes').children) x.classList.toggle('on', (x as HTMLElement).dataset.t === 'n');
  toast(kind === 'w' ? 'Warmup added' : prev.length && estimateOneRm(w, r, rir) > best ? 'New PR! Est. 1RM ' + fmt(estimateOneRm(w, r, rir)) : 'Set added');
  renderLog();
  grid();
}

/** Routine pick mode: choose an exercise to add (i null) or to swap in for item i. */
export function setPickMode(m: { i: number | null } | null) {
  ui.pickMode = m;
  $('pm').hidden = !m;
  $('addh').hidden = !!m;
  if (m) {
    const rt = store.routines()[ui.activeRoutine!];
    $('pmt').textContent = m.i == null ? 'Pick an exercise to add to ' + rt.name : 'Pick a replacement for ' + rt.items[m.i].ex;
    input('q').value = '';
    search();
    $('rcard').nextElementSibling!.scrollIntoView({ behavior: 'smooth' });
    $('q').focus();
  }
}

// ---------- the day's log ----------
const kindOptions = (s: LoggedSet) =>
  (['n', 'w', 'd', 'f'] as SetKind[]).map(x => html`<option value=${x} ?selected=${setKind(s) === x}>${KIND_NAME[x]}</option>`);

function clipButton(inline?: boolean) {
  const clip = store.clip;
  if (!clip || clip.from === ui.day) return '';
  const b = html`<button data-paste="1">${`Paste ${shortDay(clip.from)} (${clip.sets.length} sets)`}</button>`;
  return inline ? b : html`<div class="chips" style="margin-top:10px">${b}</div>`;
}

export function renderLog() {
  const state = store.state;
  const sets = daySets();
  const h = exerciseHistory(state.days);
  const groups: Record<string, LoggedSet[]> = {};
  for (const s of sets) (groups[s.ex] = groups[s.ex] || []).push(s);
  const d = longDay(ui.day);
  if (!sets.length) return paint($('daylog'), html`<div class="card"><div class="mute">${`${d}: nothing logged yet.`}</div>${clipButton()}</div>`);
  let vol = 0;
  const cards = Object.entries(groups).map(([n, ss]) => {
    const before = (h[n] || []).filter(s => s.d < ui.day);
    let best = Math.max(0, ...before.map(e1));
    const chips = ss.map(s => {
      if (!s.wu) vol += s.w * s.r;
      const pr = !s.wu && before.length && e1(s) > best;
      if (!s.wu && e1(s) > best) best = e1(s);
      if (s.id === ui.editingSet)
        return html`<span class="set" style="padding:6px;gap:6px"><input type="number" inputmode="decimal" step="any" id="ew" value=${s.w} style="width:84px;padding:6px 8px" aria-label="Weight"> × <input type="number" inputmode="numeric" id="er" value=${s.r} style="width:56px;padding:6px 8px" aria-label="Reps">${rirOptions(s.rir, 'eq')}<select id="et" aria-label="Set type" style="padding:6px 4px">${kindOptions(s)}</select><button data-save=${s.id} class="pri" style="min-width:52px;padding:0 10px">Save</button><button data-del=${s.id} aria-label="Delete set">✕</button></span>`;
      const k = setKind(s);
      return html`<span class=${`set ${s.wu ? 'wu' : ''}`}>${k !== 'n' ? html`<span class="wtag">${KIND_LABEL[k]}</span>` : ''}<button data-ed=${s.id} style="background:none;color:inherit;padding:0 4px 0 0;font-weight:500;min-width:0">${fmt(s.w) + ' × ' + s.r}${s.rir != null ? html`<span class="rq" style="color:var(--mute);font-weight:400">${' @' + rirLabel(s.rir)}</span>` : ''}</button>${pr ? html`<span class="pr">PR</span>` : ''}<button data-del=${s.id} aria-label="Delete set">✕</button></span>`;
    });
    return html`<div class="card ex"><h3><span class="exl" data-exname=${n}>${n}</span></h3><div class="sets">${chips}</div></div>`;
  });
  const cur = state.days[ui.day].rt || '';
  const opts = ['', ...store.routines().map(r => r.name)];
  if (cur && !opts.includes(cur)) opts.push(cur);
  const working = sets.filter(x => !x.wu).length,
    warm = sets.filter(x => x.wu).length;
  paint(
    $('daylog'),
    html`<div class="card" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><div><b>${d}</b><div class="mute">${`${working + (working === 1 ? ' set' : ' sets')}${warm ? ` + ${warm} warmup` : ''} · ${fmt(vol)} ${state.units} total volume · tap a set to edit`}</div></div><select id="drt" aria-label="Day type" style="width:auto">${opts.map(o => html`<option value=${o} ?selected=${o === cur}>${o ? o + ' day' : 'No routine'}</option>`)}</select><div class="chips" style="width:100%"><button data-copy="1">Copy day</button>${clipButton(true)}<button data-clear="1" style="color:var(--acc)">Clear day</button></div></div>${state.days[ui.day].note ? html`<div class="card"><b>Session note</b><p style="margin:4px 0 0">${state.days[ui.day].note}</p></div>` : ''}${cards}`,
  );
}

function paste() {
  const clip = store.clip!;
  const now = Date.now();
  const add = clip.sets.map((s, i) => withKind({ id: uid(), ex: s.ex, w: s.w, r: s.r, rir: s.rir ?? null, t: now + i }, setKind(s)));
  store.setDay(ui.day, daySets().concat(add), (store.state.days[ui.day] && store.state.days[ui.day].rt) || clip.rt || '');
  ui.activeRoutine = null;
  renderLog();
  renderRoutine();
  grid();
  toast('Pasted ' + add.length + ' sets');
}

function onDayLogClick(e: Event) {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const state = store.state;
  const ds = b.dataset;
  if (ds.copy) {
    const dd = state.days[ui.day];
    store.setClip({ from: ui.day, rt: dd.rt || '', sets: dd.sets.map(s => withKind({ ex: s.ex, w: s.w, r: s.r, rir: s.rir ?? null }, setKind(s))) });
    return toast('Copied ' + store.clip!.sets.length + ' sets. Open another day to paste');
  }
  if (ds.paste) {
    const has = state.days[ui.day] && state.days[ui.day].sets.length;
    if (has)
      ask(
        `Add ${store.clip!.sets.length} sets from ${shortDay(store.clip!.from)} to ${shortDay(ui.day)}? Its ${state.days[ui.day].sets.length} existing sets stay.`,
        paste,
      );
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
          store.setDay(dd, []);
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
    store.setDay(ui.day, sets);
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
      store.setDay(ui.day, sets);
      renderLog();
      renderRoutine();
      grid();
    });
}

export function initLog() {
  $('mprev').onclick = () => {
    ui.monthView.setMonth(ui.monthView.getMonth() - 1);
    grid();
  };
  $('mnext').onclick = () => {
    ui.monthView.setMonth(ui.monthView.getMonth() + 1);
    grid();
  };
  $('mtoday').onclick = () => {
    const n = new Date();
    ui.monthView = new Date(n.getFullYear(), n.getMonth(), 1);
    goDay(toYmd(n));
  };
  input('day').value = ui.day;
  $('day').onchange = () => goDay(input('day').value || todayYmd());
  $('dprev').onclick = () => {
    const p = parseYmd(ui.day);
    p.setDate(p.getDate() - 1);
    goDay(toYmd(p));
  };
  $('dnext').onclick = () => {
    const p = parseYmd(ui.day);
    p.setDate(p.getDate() + 1);
    goDay(toYmd(p));
  };
  $('pastx').onclick = () => goDay(todayYmd());
  $('grid').onclick = e => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
    if (c) openDay(c.dataset.d!);
  };
  $('grid').onkeydown = e => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('[data-d]');
    if (c && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openDay(c.dataset.d!);
    }
  };
  $('todayBtn').onclick = () => goDay(todayYmd());
  paint(
    $('eqf'),
    EQUIPMENT.map(
      e =>
        html`<button data-e=${e} class=${e === 'all' ? 'on' : ''}>${e === 'all' ? 'All' : e === 'body only' ? 'Bodyweight' : e[0].toUpperCase() + e.slice(1)}</button>`,
    ),
  );
  $('eqf').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    ui.equipmentFilter = b.dataset.e!;
    for (const x of $('eqf').children) x.classList.toggle('on', x === b);
    search();
  };
  $('q').oninput = search;
  $('stypes').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    for (const x of $('stypes').children) x.classList.toggle('on', x === b);
  };
  $('pmx').onclick = () => setPickMode(null);
  $('results').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (ui.pickMode) {
      const rs = structuredClone(store.routines());
      const items = rs[ui.activeRoutine!].items;
      const n = b.dataset.n!;
      if (ui.pickMode.i == null) items.push({ ex: n, sets: 2, w: '', r: '', note: '' });
      else {
        items[ui.pickMode.i].ex = n;
        items[ui.pickMode.i].note = '';
      }
      const msg = ui.pickMode.i != null ? 'Swapped' : 'Added to routine';
      store.saveRoutines(rs);
      setPickMode(null);
      input('q').value = '';
      search();
      renderRoutine();
      toast(msg);
      $('rcard').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    pick(b.dataset.n!);
  };
  $('unpick').onclick = () => {
    ui.picked = null;
    $('picked').hidden = true;
    $('results').hidden = false;
    $('eqf').hidden = false;
    $('q').hidden = false;
    input('q').value = '';
    search();
    $('q').focus();
  };
  $('add').onclick = addSingleSet;
  $('r').onkeydown = e => {
    if (e.key === 'Enter') $('add').click();
  };
  $('daylog').onclick = onDayLogClick;
  $('daylog').onkeydown = e => {
    const id = (e.target as HTMLElement).id;
    if (e.key === 'Enter' && (id === 'ew' || id === 'er')) $('daylog').querySelector<HTMLElement>('[data-save]')!.click();
    if (e.key === 'Escape') {
      ui.editingSet = null;
      renderLog();
    }
  };
  $('daylog').onchange = e => {
    const t = e.target as HTMLSelectElement;
    if (t.id !== 'drt') return;
    const v = t.value;
    store.setDayTag(ui.day, v);
    ui.activeRoutine = null;
    renderRoutine();
    grid();
    toast(v ? 'Marked as ' + v + ' day' : 'Routine tag removed');
  };
}
