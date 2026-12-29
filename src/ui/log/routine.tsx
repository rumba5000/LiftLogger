/** Routine card on the Log screen: chips, set tables, routine editor, and the workout session bar. */
import { Fragment } from 'react';
import { estimateOneRm, parseRir } from '../../domain/oneRm';
import { DEFAULT_REST_SECONDS, nextRoutineIndex, REST_OPTIONS, WARMUP_REST_CAP } from '../../domain/routines';
import { exerciseHistory, NEXT_KIND, setKind, uid, withKind, workingSets } from '../../domain/sets';
import type { SetKind } from '../../domain/types';
import { initAudio } from '../../platform/audio';
import { setWakeLock } from '../../platform/wakeLock';
import { ask, toast, undoToast } from '../app/frame';
import { startRest } from '../app/restTimer';
import { byId, isOn, paint, pendingFor, repo, setText, todayYmd, ui } from '../app/store';
import { SetTable } from '../components/SetTable';
import { fmt } from '../format';
import { grid, renderLog, setPickMode } from './log';
import { finishSession, openPlates } from './sheets';

let sessionTick: ReturnType<typeof setInterval> | null = null;

export function renderSessionBar() {
  const sess = repo.getSession();
  if (sess && sess.day === ui.day && isOn('session')) {
    const m = Math.floor((Date.now() - sess.start) / 60000);
    const sets = workingSets(repo.state.days, ui.day);
    const vol = sets.reduce((a, x) => a + x.w * x.r, 0);
    paint(
      'sessbar',
      <div className="sb">
        <span className="dot"></span>
        <div style={{ flex: '1', minWidth: '0' }}>
          <b>{sess.rt || 'Workout'}</b>{' '}
          <span className="mute">{`${Math.floor(m / 60) ? Math.floor(m / 60) + 'h ' : ''}${m % 60} min · ${sets.length} sets · ${fmt(vol)} ${repo.state.units}`}</span>
        </div>
        <button id="platesBtn">Plates</button>
        <button className="pri" id="finishBtn">
          Finish
        </button>
      </div>,
    );
    if (!sessionTick)
      sessionTick = setInterval(() => {
        const s = repo.getSession();
        if (s && s.day === ui.day && ui.tab === 'log') renderSessionBar();
      }, 30000);
  } else if (ui.activeRoutine != null && !ui.editingRoutines && isOn('session'))
    paint(
      'sessbar',
      <div className="sb">
        <div style={{ flex: '1' }} className="mute">
          Check off sets as you go, or start the clock first.
        </div>
        <button id="platesBtn">Plates</button>
        <button className="pri" id="startBtn">
          Start workout
        </button>
      </div>,
    );
  else if (ui.activeRoutine != null && !ui.editingRoutines && isOn('plates'))
    paint(
      'sessbar',
      <div className="sb" style={{ justifyContent: 'flex-end' }}>
        <button id="platesBtn">Plates</button>
      </div>,
    );
  else paint('sessbar', null);
}

export function startSession(routineName: string) {
  const s = repo.getSession();
  if (!isOn('session') || (s && s.day === ui.day)) return;
  repo.setSession({ day: ui.day, rt: routineName, start: Date.now() });
  if (isOn('wake')) void setWakeLock(true);
  renderSessionBar();
}

export function renderRoutine() {
  const rs = repo.routines();
  const tagged = repo.state.days[ui.day] && repo.state.days[ui.day].rt;
  if (tagged && ui.activeRoutine == null) {
    const i = rs.findIndex(r => r.name === tagged);
    if (i >= 0) ui.activeRoutine = i;
  }
  if (ui.activeRoutine != null && ui.activeRoutine >= rs.length) ui.activeRoutine = null;
  const ar = ui.activeRoutine,
    editing = ui.editingRoutines;
  const nu = nextRoutineIndex(repo.state.days, rs, ui.day);
  paint(
    'rchips',
    <>
      {rs.map((r, i) => (
        <button data-r={i} className={`${i === ar ? 'on' : ''} ${i === nu && ar == null ? 'next' : ''}`} key={i}>
          {r.name}
        </button>
      ))}
      {editing ? <button data-new="1">+ New</button> : null}
    </>,
  );
  setText('redit', editing ? 'Done' : 'Edit');
  setText('rhint', ar == null ? 'Next up: ' + (rs[nu] ? rs[nu].name : '') + '. Tap a routine to start.' : '');
  if (ar == null) {
    paint('rbody', null);
    renderSessionBar();
    return;
  }
  const r = rs[ar];
  const ssOn = isOn('ss');
  if (editing)
    paint(
      'rbody',
      <>
        <div className="ed" style={{ margin: '8px 0' }}>
          <input id="rname" defaultValue={r.name} aria-label="Routine name" style={{ flex: '1' }} />
          <button data-del-r="1">Delete routine</button>
        </div>
        {r.items.map((it, i) => (
          <div className={`ri ${ssOn && (it.ss || (i && r.items[i - 1].ss)) ? 'ss' : ''}`} key={i}>
            <div className="rh">
              <b>{it.ex}</b>
              <span className="cnt">{it.sets + ' sets'}</span>
            </div>
            {'\n    '}
            <div className="ed">
              <button data-up={i} disabled={!i}>
                Move up
              </button>
              <button data-swap={i}>Swap</button>
              <button data-ns={i}>{it.sets + ' sets'}</button>
              {isOn('rest') ? <button data-rest={i}>{`Rest ${it.rest || DEFAULT_REST_SECONDS}s`}</button> : null}
              {i < r.items.length - 1 && ssOn ? (
                <button data-link={i} className={it.ss ? 'on' : ''} aria-pressed={!!it.ss}>
                  {it.ss ? 'Superset with next ✓' : 'Superset with next'}
                </button>
              ) : null}
              <button data-rm={i}>Remove</button>
            </div>
            {'\n    '}
            <input
              data-note={i}
              defaultValue={it.note || ''}
              placeholder="Pinned note (seat height, grip...)"
              aria-label={`Pinned note for ${it.ex}`}
              style={{ marginTop: '6px' }}
            />
          </div>
        ))}
        <button id="radd" style={{ marginTop: '8px', width: '100%' }}>
          + Add exercise
        </button>
      </>,
    );
  else {
    let gi = 0;
    paint(
      'rbody',
      r.items.map((it, i) => {
        const inSS = ssOn && (it.ss || (i && r.items[i - 1].ss));
        const start = inSS && !(i && r.items[i - 1].ss);
        if (start) gi++;
        return (
          <Fragment key={i}>
            {start ? <div className="ssl">Superset</div> : null}
            <SetTable item={it} i={i} routineName={r.name} group={inSS ? 'g' + gi : ''} />
          </Fragment>
        );
      }),
    );
  }
  renderSessionBar();
}

const refresh = () => {
  renderRoutine();
  renderLog();
  grid();
};

function onRoutineBodyClick(e: Event) {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const day = ui.day;
  const rs = structuredClone(repo.routines());
  const items = rs[ui.activeRoutine!].items;
  const ds = b.dataset;
  const ki = (v: string) => v.split(':').map(Number);
  const daySets = () => (repo.state.days[ui.day] ? repo.state.days[ui.day].sets : []);

  if (ds.ck) {
    initAudio();
    const [i, k] = ki(ds.ck);
    const item = items[i];
    const p = pendingFor(item.ex);
    const row = b.closest('.sr')!;
    const w = parseFloat(row.querySelector<HTMLInputElement>('[data-pw]')!.value),
      r = parseInt(row.querySelector<HTMLInputElement>('[data-pr]')!.value, 10);
    const rir = isOn('rir') ? parseRir(row.querySelector<HTMLSelectElement>('[data-pq]')!.value) : null;
    if (!(w >= 0) || !(r > 0)) return toast('Enter weight and reps');
    const kind: SetKind = isOn('types') ? p.types[k] || 'n' : 'n';
    const prev = exerciseHistory(repo.state.days)[item.ex] || [];
    const best = Math.max(0, ...prev.map(s => estimateOneRm(s.w, s.r, s.rir)));
    const working = daySets().filter(s => s.ex === item.ex && !s.wu).length;
    if (kind !== 'w' && working >= item.sets && p.extra > 0) p.extra--;
    p.types.splice(k, 1);
    p.vals.splice(k, 1);
    const sets = daySets().slice();
    sets.push(withKind({ id: uid(), ex: item.ex, w, r, rir, t: Date.now() }, kind));
    void repo.setDaySets(day, sets, rs[ui.activeRoutine!].name);
    const isToday = day === todayYmd();
    if (isToday && isOn('session')) startSession(rs[ui.activeRoutine!].name);
    const midSuperset = item.ss && isOn('ss');
    const rest = kind === 'w' ? Math.min(WARMUP_REST_CAP, item.rest || DEFAULT_REST_SECONDS) : item.rest || DEFAULT_REST_SECONDS;
    if (!midSuperset && isToday && isOn('rest')) startRest(rest, 'Rest after ' + item.ex);
    toast(
      kind === 'w'
        ? 'Warmup logged'
        : kind === 'n' && prev.length && estimateOneRm(w, r, rir) > best
          ? 'New PR! Est. 1RM ' + fmt(estimateOneRm(w, r, rir))
          : midSuperset
            ? 'Logged: next exercise in the superset'
            : 'Set logged',
    );
    return refresh();
  }
  if (ds.un) {
    const id = ds.un;
    const sets = repo.state.days[day].sets;
    const removed = sets.find(x => x.id === id)!;
    void repo.setDaySets(
      day,
      sets.filter(x => x.id !== id),
    );
    refresh();
    // as in legacy, Undo restores into the day selected when Undo is tapped
    undoToast('Set removed', () => {
      const cur = daySets().slice();
      cur.push(removed);
      cur.sort((a, c) => a.t - c.t);
      void repo.setDaySets(ui.day, cur);
      refresh();
    });
    return;
  }
  if (ds.pt) {
    const [i, k] = ki(ds.pt);
    const p = pendingFor(items[i].ex);
    p.types[k] = NEXT_KIND[p.types[k] || 'n'];
    return renderRoutine();
  }
  if (ds.ty) {
    const id = ds.ty;
    void repo.setDaySets(
      day,
      repo.state.days[day].sets.map(s => (s.id === id ? withKind({ ...s }, NEXT_KIND[setKind(s)]) : s)),
    );
    return refresh();
  }
  if (ds.xs != null) {
    pendingFor(items[+ds.xs].ex).extra++;
    return renderRoutine();
  }
  if (ds.xr != null) {
    const p = pendingFor(items[+ds.xr].ex);
    if (p.extra > 0) p.extra--;
    return renderRoutine();
  }
  // routine editor
  if (ds.rest != null) {
    const x = items[+ds.rest];
    x.rest = REST_OPTIONS[(REST_OPTIONS.indexOf(x.rest || DEFAULT_REST_SECONDS) + 1) % REST_OPTIONS.length];
  } else if (ds.link != null) {
    const x = items[+ds.link];
    x.ss = !x.ss;
  }
  if (ds.up != null) {
    const i = +ds.up;
    [items[i - 1], items[i]] = [items[i], items[i - 1]];
  } else if (ds.rm != null) items.splice(+ds.rm, 1);
  else if (ds.ns != null) {
    const x = items[+ds.ns];
    x.sets = (x.sets % 5) + 1;
  } else if (ds.swap != null) return setPickMode({ i: +ds.swap });
  else if (b.id === 'radd') return setPickMode({ i: null });
  else if (ds.delR) {
    ask('Delete the ' + rs[ui.activeRoutine!].name + ' routine? Logged sets stay.', () => {
      const x = structuredClone(repo.routines());
      x.splice(ui.activeRoutine!, 1);
      ui.activeRoutine = null;
      void repo.saveRoutines(x);
      renderRoutine();
    });
    return;
  }
  void repo.saveRoutines(rs);
  renderRoutine();
}

export function initRoutine() {
  byId('redit').addEventListener('click', () => {
    ui.editingRoutines = !ui.editingRoutines;
    if (!ui.editingRoutines) setPickMode(null);
    if (ui.editingRoutines && ui.activeRoutine == null) ui.activeRoutine = nextRoutineIndex(repo.state.days, repo.routines(), ui.day);
    renderRoutine();
  });
  byId('rchips').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.new) {
      const rs = structuredClone(repo.routines());
      rs.push({ name: 'Routine ' + (rs.length + 1), items: [] });
      void repo.saveRoutines(rs);
      ui.activeRoutine = rs.length - 1;
      return renderRoutine();
    }
    const i = +b.dataset.r!;
    ui.activeRoutine = ui.activeRoutine === i && !ui.editingRoutines ? null : i;
    renderRoutine();
  });
  const body = byId('rbody');
  body.addEventListener('input', e => {
    const d = (e.target as HTMLElement).dataset;
    const key = d.pw || d.pr || d.pq;
    if (!key) return;
    const [i, k] = key.split(':').map(Number);
    const p = pendingFor(repo.routines()[ui.activeRoutine!].items[i].ex);
    const v = (p.vals[k] = p.vals[k] || {});
    const value = (e.target as HTMLInputElement).value;
    if (d.pw) v.w = value;
    else if (d.pr) v.r = value;
    else v.q = value;
  });
  body.addEventListener('change', e => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.note != null) {
      const rs = structuredClone(repo.routines());
      rs[ui.activeRoutine!].items[+t.dataset.note].note = t.value.trim();
      void repo.saveRoutines(rs);
      return;
    }
    if (t.id === 'rname') {
      const rs = structuredClone(repo.routines());
      const old = rs[ui.activeRoutine!].name;
      const name = t.value.trim() || old;
      rs[ui.activeRoutine!].name = name;
      for (const d in repo.state.days) if (repo.state.days[d].rt === old) void repo.setDayTag(d, name);
      void repo.saveRoutines(rs);
      renderRoutine();
      grid();
    }
  });
  body.addEventListener('click', onRoutineBodyClick);
  document.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('#startBtn,#finishBtn,#platesBtn');
    if (!b) return;
    initAudio();
    if (b.id === 'startBtn') startSession(repo.routines()[ui.activeRoutine!].name);
    else if (b.id === 'finishBtn') finishSession();
    else openPlates();
  });
}
