/** Routine set table for one exercise: logged rows, pending rows with inputs, + Set / − Set. */
import { html } from 'lit-html';
import { setTableRows } from '../../domain/routines';
import { KIND_NAME } from '../../domain/sets';
import type { LoggedSet, RoutineItem } from '../../domain/types';
import { isOn, pendingFor, store, ui } from '../app';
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
const rirSelect = (value: string, key: string) =>
  html`<select data-pq=${key} aria-label="Reps in reserve">${RIR_CHOICES.map(([k, l]) => html`<option value=${k} ?selected=${String(value ?? '') === k}>${l}</option>`)}</select>`;
const previousText = (s: LoggedSet | undefined) => (s ? fmt(s.w) + '×' + s.r + (s.wu ? ' W' : '') : '—');

/** `group` is the superset class ('g1', 'g2' …) or ''. */
export function setTable(item: RoutineItem, i: number, routineName: string, group: string) {
  const state = store.state;
  const typesOn = isOn('types');
  const { rows, working } = setTableRows(state.days, ui.day, item, routineName, pendingFor(item.ex), typesOn, state.prevMode);
  const done = working >= item.sets;
  return html`<div class=${`ri ${group ? 'ss ' + group : ''}`}><div class="rh"><b class="exl" data-exname=${item.ex}>${item.ex}</b><span class=${`cnt ${done ? 'done' : ''}`}>${`${done ? '✓ ' : ''}${working}/${item.sets}`}</span></div>${item.note && isOn('notes') ? html`<div class="note pin">${item.note}</div>` : ''}<div class="st"><div class="sth"><span>Set</span><span>Previous</span><span>${state.units}</span><span>Reps</span><span>RIR</span><span></span></div>${rows.map(
    r => {
      const cls = `sr${r.done ? ' done' : ''} ${r.t !== 'n' ? 't-' + r.t : ''}`;
      const label = `Set type: ${KIND_NAME[r.t]}. Tap to change`;
      if (r.done) {
        const s = r.s;
        return html`<div class=${cls}><button class="sn" ?disabled=${!typesOn} data-ty=${s.id} aria-label=${label}>${r.num}</button><span class="pv">${previousText(r.prev)}</span><span class="v">${fmt(s.w)}</span><span class="v">${s.r}</span><span class="v q">${s.rir != null ? rirLabel(s.rir) : '–'}</span><button class="ck on" data-un=${s.id} aria-label="Completed. Tap to undo">✓</button></div>`;
      }
      const key = `${i}:${r.k}`;
      return html`<div class=${cls}><button class="sn" ?disabled=${!typesOn} data-pt=${key} aria-label=${label}>${r.num}</button><span class="pv">${previousText(r.prev)}</span><input type="number" inputmode="decimal" step="any" value=${r.w} data-pw=${key} aria-label="Weight"><input type="number" inputmode="numeric" value=${r.r} data-pr=${key} aria-label="Reps">${rirSelect(r.q, key)}<button class="ck" data-ck=${key} aria-label="Complete set">✓</button></div>`;
    },
  )}</div><div class="ed" style="margin-top:6px"><button data-xs=${i}>+ Set</button>${rows.some(r => !r.done) && pendingFor(item.ex).extra > 0 ? html`<button data-xr=${i}>− Set</button>` : ''}</div></div>`;
}
