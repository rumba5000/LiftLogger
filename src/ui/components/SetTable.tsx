/** Routine set table for one exercise: logged rows, pending rows with inputs, + Set / − Set. */
import { setTableRows } from '../../domain/routines';
import { KIND_NAME } from '../../domain/sets';
import type { LoggedSet, RoutineItem } from '../../domain/types';
import { isOn, pendingFor, repo, ui } from '../app/store';
import { fmt, rirLabel } from '../format';

const RIR_CHOICES: [string, string][] = [
  ['', '–'],
  ['0', '0'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['4', '4'],
  ['5', '5+'],
];
const previousText = (s: LoggedSet | undefined) => (s ? fmt(s.w) + '×' + s.r + (s.wu ? ' W' : '') : '—');

/** `group` is the superset class ('g1', 'g2' …) or ''. */
export function SetTable({ item, i, routineName, group }: { item: RoutineItem; i: number; routineName: string; group: string }) {
  const state = repo.state;
  const typesOn = isOn('types');
  const { rows, working } = setTableRows(state.days, ui.day, item, routineName, pendingFor(item.ex), typesOn, state.prevMode);
  const done = working >= item.sets;
  return (
    <div className={`ri ${group ? 'ss ' + group : ''}`}>
      <div className="rh">
        <b className="exl" data-exname={item.ex}>
          {item.ex}
        </b>
        <span className={`cnt ${done ? 'done' : ''}`}>{`${done ? '✓ ' : ''}${working}/${item.sets}`}</span>
      </div>
      {item.note && isOn('notes') ? <div className="note pin">{item.note}</div> : null}
      <div className="st">
        <div className="sth">
          <span>Set</span>
          <span>Previous</span>
          <span>{state.units}</span>
          <span>Reps</span>
          <span>RIR</span>
          <span></span>
        </div>
        {rows.map((r, n) => {
          const cls = `sr${r.done ? ' done' : ''} ${r.t !== 'n' ? 't-' + r.t : ''}`;
          const label = `Set type: ${KIND_NAME[r.t]}. Tap to change`;
          if (r.done) {
            const s = r.s;
            return (
              <div className={cls} key={n}>
                <button className="sn" disabled={!typesOn} data-ty={s.id} aria-label={label}>
                  {String(r.num)}
                </button>
                <span className="pv">{previousText(r.prev)}</span>
                <span className="v">{fmt(s.w)}</span>
                <span className="v">{String(s.r)}</span>
                <span className="v q">{s.rir != null ? rirLabel(s.rir) : '–'}</span>
                <button className="ck on" data-un={s.id} aria-label="Completed. Tap to undo">
                  ✓
                </button>
              </div>
            );
          }
          const key = `${i}:${r.k}`;
          return (
            <div className={cls} key={n}>
              <button className="sn" disabled={!typesOn} data-pt={key} aria-label={label}>
                {String(r.num)}
              </button>
              <span className="pv">{previousText(r.prev)}</span>
              <input type="number" inputMode="decimal" step="any" defaultValue={String(r.w)} data-pw={key} aria-label="Weight" />
              <input type="number" inputMode="numeric" defaultValue={String(r.r)} data-pr={key} aria-label="Reps" />
              <select data-pq={key} aria-label="Reps in reserve" defaultValue={String(r.q ?? '')}>
                {RIR_CHOICES.map(([k, l]) => (
                  <option value={k} key={k}>
                    {l}
                  </option>
                ))}
              </select>
              <button className="ck" data-ck={key} aria-label="Complete set">
                ✓
              </button>
            </div>
          );
        })}
      </div>
      <div className="ed" style={{ marginTop: '6px' }}>
        <button data-xs={i}>+ Set</button>
        {rows.some(r => !r.done) && pendingFor(item.ex).extra > 0 ? <button data-xr={i}>− Set</button> : null}
      </div>
    </div>
  );
}
