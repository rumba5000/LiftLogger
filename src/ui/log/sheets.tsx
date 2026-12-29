/** Bottom-sheet content: workout finish summary, plate calculator, exercise pages. */
import { parseYmd } from '../../domain/dates';
import { EXERCISE_BY_NAME, groupLabel } from '../../domain/muscles';
import { estimateOneRm } from '../../domain/oneRm';
import { BAR_OPTIONS, plateMath } from '../../domain/plates';
import { repRecords } from '../../domain/progress';
import { finishSummary, MIN_STORED_MINUTES, sessionMinutes } from '../../domain/session';
import { exerciseHistory } from '../../domain/sets';
import type { DatedSet } from '../../domain/types';
import { setWakeLock } from '../../platform/wakeLock';
import { closeSheet, openSheet } from '../app/frame';
import { stopRest } from '../app/restTimer';
import { byId, input, isOn, paint, repo } from '../app/store';
import { chart } from '../components/Chart';
import { Slot } from '../components/Slot';
import { fmt, monthDayYear, rirLabel } from '../format';
import { openDay, renderLog } from './log';
import { renderSessionBar } from './routine';

const e1 = (s: Pick<DatedSet, 'w' | 'r' | 'rir'>) => estimateOneRm(s.w, s.r, s.rir);
const TEXTAREA = { width: '100%', fontSize: '16px', borderRadius: '10px', border: '1px solid var(--line)', background: 'var(--card)', padding: '10px' };

// ---------- finish summary ----------
export function finishSession() {
  const s0 = repo.getSession();
  if (!s0) return;
  const state = repo.state;
  const mins = sessionMinutes(s0, Date.now());
  if (state.days[s0.day] && mins >= MIN_STORED_MINUTES) void repo.setDayDuration(s0.day, mins);
  const { sets, prs, thisWeek, lastWeek, hit, volume } = finishSummary(state.days, s0, state.units);
  const note = (state.days[s0.day] && state.days[s0.day].note) || '';
  const save = () => {
    const n = input('snote').value.trim();
    if (repo.state.days[s0.day]) void repo.setDayNote(s0.day, n);
    closeSheet();
  };
  openSheet(
    <>
      <h2>{(s0.rt || 'Workout') + ' done'}</h2>
      <div className="stats" style={{ margin: '8px 0' }}>
        <div className="stat">
          <div className="big">{String(mins)}</div>
          <div className="mute">minutes</div>
        </div>
        <div className="stat">
          <div className="big">{String(sets.length)}</div>
          <div className="mute">working sets</div>
        </div>
        <div className="stat">
          <div className="big">{fmt(volume)}</div>
          <div className="mute">{state.units + ' volume'}</div>
        </div>
      </div>
      {prs.length ? (
        <>
          <h3 style={{ margin: '10px 0 4px' }}>PRs</h3>
          {prs.map((p, i) => (
            <div className="prl" key={i}>
              <span className="pr">PR</span>
              {' ' + p}
            </div>
          ))}
        </>
      ) : (
        <p className="mute">No new PRs this session.</p>
      )}
      {hit.length ? (
        <>
          <h3 style={{ margin: '12px 0 4px' }}>Weekly sets so far vs. last week</h3>
          {hit.map(m => (
            <div className="mrow" key={m}>
              <span>{groupLabel(m)}</span>
              <div className="bar">
                <span style={{ width: `${Math.min(100, ((thisWeek[m] || 0) / 20) * 100)}%` }}></span>
              </div>
              <span className="n">{fmt(thisWeek[m] || 0) + ' / ' + fmt(lastWeek[m] || 0)}</span>
            </div>
          ))}
        </>
      ) : null}
      <label className="mute" htmlFor="snote" style={{ display: 'block', marginTop: '12px' }}>
        Session note
      </label>
      <textarea id="snote" rows={3} style={TEXTAREA} defaultValue={note}></textarea>
      {'\n    '}
      <button className="pri" id="sdone" style={{ width: '100%', marginTop: '10px' }} onClick={save}>
        Save and close
      </button>
    </>,
  );
  repo.setSession(null);
  void setWakeLock(false);
  stopRest();
  renderSessionBar();
  renderLog();
}

// ---------- plate calculator ----------
let plateTarget: HTMLInputElement | null = null;

export function openPlates() {
  const state = repo.state;
  const v = (plateTarget && parseFloat(plateTarget.value)) || '';
  const kg = state.units === 'kg';
  const bar = state.pbar ?? (kg ? 20 : 45);
  openSheet(
    <>
      <h2>Plate math</h2>
      <div className="prof" style={{ marginTop: '6px' }}>
        <div>
          <label htmlFor="pt">{`Target (${state.units})`}</label>
          <input id="pt" type="number" inputMode="decimal" step="any" defaultValue={String(v)} />
        </div>
        <div>
          <label htmlFor="pb">Bar or sled</label>
          <select id="pb" defaultValue={String(BAR_OPTIONS[state.units].find(([w]) => bar == w)?.[0] ?? '')}>
            {BAR_OPTIONS[state.units].map(([w, l]) => (
              <option value={w} key={w}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Slot id="pres" style={{ marginTop: '12px' }} />
      <p className="mute">
        For plate-loaded machines like the T-bar or leg press, pick "Plate-loaded" and enter the plate weight you log. Cable and selector stacks use the
        machine's own increments.
      </p>
    </>,
  );
  const calc = () => {
    const t = parseFloat(input('pt').value),
      b = +input('pb').value;
    void repo.savePreferences({ pbar: b });
    const res = plateMath(t, b, state.units);
    if (!res.ok) return paint('pres', <div className="mute">{res.justBar ? 'Just the bar.' : 'Enter a target above the bar weight.'}</div>);
    paint(
      'pres',
      <>
        <div className="mute">Each side</div>
        <div className="plates">
          {res.perSide.map(([p, n]) => (
            <span className="plate" style={{ ['--h' as string]: `${30 + +p * (kg ? 2.4 : 1.2)}px` }} key={p}>
              {n + '×' + p}
            </span>
          ))}
        </div>
        <div style={{ marginTop: '8px' }}>
          <b>{fmt(res.loaded) + ' ' + state.units}</b>
          {res.loaded < t ? (
            <>
              {' '}
              <span className="mute">{`(closest without going over; ${fmt(t - res.loaded)} short)`}</span>
            </>
          ) : null}
        </div>
      </>,
    );
  };
  byId('pt').addEventListener('input', calc);
  byId('pb').addEventListener('change', calc);
  calc();
}

// ---------- exercise page ----------
export function openExercisePage(n: string) {
  const state = repo.state;
  const h = exerciseHistory(state.days)[n] || [];
  const x = EXERCISE_BY_NAME[n];
  if (!h.length)
    return openSheet(
      <>
        <h2>{n}</h2>
        <div className="mute">{x ? x.primary.map(groupLabel).join(', ') : ''}</div>
        <p>No working sets logged yet.</p>
      </>,
    );
  const byDay: Record<string, DatedSet[]> = {};
  for (const s of h) (byDay[s.d] = byDay[s.d] || []).push(s);
  const ds = Object.keys(byDay).sort();
  let best = h[0];
  for (const s of h) if (e1(s) > e1(best)) best = s;
  const heavy = h.reduce((a, s) => (s.w > a.w ? s : a)),
    most = h.reduce((a, s) => (s.r > a.r ? s : a)),
    bestVol = h.reduce((a, s) => (s.w * s.r > a.w * a.r ? s : a));
  const sessionVolMax = Math.max(...ds.map(d => byDay[d].reduce((a, s) => a + s.w * s.r, 0)));
  const rm = repRecords(h);
  openSheet(
    <>
      <h2>{n}</h2>
      <div className="mute">
        {x ? x.primary.map(groupLabel).join(', ') + (x.secondary.length ? ' · also ' + x.secondary.map(groupLabel).join(', ') : '') : 'Custom exercise'}
      </div>
      {'\n   '}
      <div className="stats" style={{ margin: '10px 0' }}>
        <div className="stat">
          <div className="big">{fmt(e1(best))}</div>
          <div className="mute">Best est. 1RM</div>
        </div>
        <div className="stat">
          <div className="big">{fmt(heavy.w)}</div>
          <div className="mute">{`Heaviest (${state.units})`}</div>
        </div>
        <div className="stat">
          <div className="big">{fmt(bestVol.w * bestVol.r)}</div>
          <div className="mute">Best set volume</div>
        </div>
        <div className="stat">
          <div className="big">{String(most.r)}</div>
          <div className="mute">Most reps</div>
        </div>
      </div>
      {'\n   '}
      <h3 style={{ margin: '8px 0 2px' }}>Est. 1RM per session</h3>
      <Slot id="exc" tag="svg" className="chart" />
      {'\n   '}
      <h3 style={{ margin: '12px 0 4px' }}>Rep records</h3>
      <div className="mute" style={{ fontSize: '13px' }}>
        Heaviest weight for each rep count. Tap one to open that day.
      </div>
      <div className="rmt">
        {Object.keys(rm)
          .sort((a, b) => +a - +b)
          .map(r => (
            <button className="rmr" data-day={rm[+r].d} key={r}>
              <span>{`${r} rep${+r > 1 ? 's' : ''}`}</span>
              <b>{fmt(rm[+r].w)}</b>
              <span className="mute">{monthDayYear(rm[+r].d)}</span>
            </button>
          ))}
      </div>
      {'\n   '}
      <div className="mute" style={{ fontSize: '13px', marginTop: '6px' }}>{`Best session volume: ${fmt(sessionVolMax)} ${state.units}`}</div>
      {'\n   '}
      <h3 style={{ margin: '12px 0 4px' }}>History</h3>
      {ds
        .slice()
        .reverse()
        .slice(0, 30)
        .map(d => (
          <button className="hrow" data-day={d} key={d}>
            <span>{monthDayYear(d) + (state.days[d] && state.days[d].rt ? ' · ' + state.days[d].rt : '')}</span>
            <span>{byDay[d].map(s => fmt(s.w) + '×' + s.r + (s.rir != null ? '@' + rirLabel(s.rir) : '')).join(', ')}</span>
          </button>
        ))}
    </>,
  );
  requestAnimationFrame(() => chart('exc', [{ pts: ds.map(d => ({ x: parseYmd(d).getTime(), y: Math.max(...byDay[d].map(e1)) })), c: 'var(--acc)' }]));
}

export function initSheets() {
  document.addEventListener('focusin', e => {
    const t = e.target as HTMLElement;
    if (t.matches('[data-pw],#w,[data-w]')) plateTarget = t as HTMLInputElement;
  });
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    const a = t.closest<HTMLElement>('[data-exname]');
    if (a && isOn('expages')) return openExercisePage(a.dataset.exname!);
    const d = t.closest<HTMLElement>('#sheetIn [data-day]');
    if (d) {
      closeSheet();
      openDay(d.dataset.day!);
    }
  });
}
