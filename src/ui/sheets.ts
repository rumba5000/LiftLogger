/** Bottom-sheet content: workout finish summary, plate calculator, exercise pages. */
import { html } from 'lit-html';
import { parseYmd } from '../domain/dates';
import { EXERCISE_BY_NAME, groupLabel } from '../domain/muscles';
import { estimateOneRm } from '../domain/oneRm';
import { BAR_OPTIONS, plateMath } from '../domain/plates';
import { repRecords } from '../domain/progress';
import { finishSummary, MIN_STORED_MINUTES, sessionMinutes } from '../domain/session';
import { exerciseHistory } from '../domain/sets';
import type { DatedSet } from '../domain/types';
import { setWakeLock } from '../platform/wakeLock';
import { $, isOn, input, paint, store } from './app';
import { chart } from './components/Chart';
import { closeSheet, openSheet } from './components/Sheet';
import { fmt, monthDayYear, rirLabel } from './format';
import { stopRest } from './restTimer';
import { openDay, renderLog } from './tabs/log';
import { renderSessionBar } from './tabs/routine';

const e1 = (s: Pick<DatedSet, 'w' | 'r' | 'rir'>) => estimateOneRm(s.w, s.r, s.rir);

// ---------- finish summary ----------
export function finishSession() {
  const s0 = store.session;
  if (!s0) return;
  const state = store.state;
  const mins = sessionMinutes(s0, Date.now());
  if (state.days[s0.day] && mins >= MIN_STORED_MINUTES) store.setDayDuration(s0.day, mins);
  const { sets, prs, thisWeek, lastWeek, hit, volume } = finishSummary(state.days, s0, state.units);
  const note = (state.days[s0.day] && state.days[s0.day].note) || '';
  openSheet(html`<h2>${(s0.rt || 'Workout') + ' done'}</h2><div class="stats" style="margin:8px 0"><div class="stat"><div class="big">${mins}</div><div class="mute">minutes</div></div><div class="stat"><div class="big">${sets.length}</div><div class="mute">working sets</div></div><div class="stat"><div class="big">${fmt(volume)}</div><div class="mute">${state.units + ' volume'}</div></div></div>${
    prs.length
      ? html`<h3 style="margin:10px 0 4px">PRs</h3>${prs.map(p => html`<div class="prl"><span class="pr">PR</span>${' ' + p}</div>`)}`
      : html`<p class="mute">No new PRs this session.</p>`
  }${
    hit.length
      ? html`<h3 style="margin:12px 0 4px">Weekly sets so far vs. last week</h3>${hit.map(m => html`<div class="mrow"><span>${groupLabel(m)}</span><div class="bar"><span style=${`width:${Math.min(100, ((thisWeek[m] || 0) / 20) * 100)}%`}></span></div><span class="n">${fmt(thisWeek[m] || 0) + ' / ' + fmt(lastWeek[m] || 0)}</span></div>`)}`
      : ''
  }<label class="mute" for="snote" style="display:block;margin-top:12px">Session note</label><textarea id="snote" rows="3" style="width:100%;font-size:16px;border-radius:10px;border:1px solid var(--line);background:var(--card);padding:10px" .value=${note}></textarea>
    <button class="pri" id="sdone" style="width:100%;margin-top:10px">Save and close</button>`);
  $('sdone').onclick = () => {
    const n = input('snote').value.trim();
    if (store.state.days[s0.day]) store.setDayNote(s0.day, n);
    closeSheet();
  };
  store.setSession(null);
  setWakeLock(false);
  stopRest();
  renderSessionBar();
  renderLog();
}

// ---------- plate calculator ----------
let plateTarget: HTMLInputElement | null = null;

export function openPlates() {
  const state = store.state;
  const v = (plateTarget && parseFloat(plateTarget.value)) || '';
  const kg = state.units === 'kg';
  const bar = state.pbar ?? (kg ? 20 : 45);
  openSheet(
    html`<h2>Plate math</h2><div class="prof" style="margin-top:6px"><div><label for="pt">${`Target (${state.units})`}</label><input id="pt" type="number" inputmode="decimal" step="any" value=${v}></div><div><label for="pb">Bar or sled</label><select id="pb">${BAR_OPTIONS[state.units].map(([w, l]) => html`<option value=${w} ?selected=${bar == w}>${l}</option>`)}</select></div></div><div id="pres" style="margin-top:12px"></div><p class="mute">For plate-loaded machines like the T-bar or leg press, pick "Plate-loaded" and enter the plate weight you log. Cable and selector stacks use the machine's own increments.</p>`,
  );
  const calc = () => {
    const t = parseFloat(input('pt').value),
      b = +input('pb').value;
    store.setBar(b);
    const res = plateMath(t, b, state.units);
    if (!res.ok) return paint($('pres'), html`<div class="mute">${res.justBar ? 'Just the bar.' : 'Enter a target above the bar weight.'}</div>`);
    paint(
      $('pres'),
      html`<div class="mute">Each side</div><div class="plates">${res.perSide.map(([p, n]) => html`<span class="plate" style=${`--h:${30 + +p * (kg ? 2.4 : 1.2)}px`}>${n + '×' + p}</span>`)}</div><div style="margin-top:8px"><b>${fmt(res.loaded) + ' ' + state.units}</b>${res.loaded < t ? html` <span class="mute">${`(closest without going over; ${fmt(t - res.loaded)} short)`}</span>` : ''}</div>`,
    );
  };
  $('pt').oninput = calc;
  $('pb').onchange = calc;
  calc();
}

// ---------- exercise page ----------
export function openExercisePage(n: string) {
  const state = store.state;
  const h = exerciseHistory(state.days)[n] || [];
  const x = EXERCISE_BY_NAME[n];
  if (!h.length)
    return openSheet(html`<h2>${n}</h2><div class="mute">${x ? x.primary.map(groupLabel).join(', ') : ''}</div><p>No working sets logged yet.</p>`);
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
  openSheet(html`<h2>${n}</h2><div class="mute">${x ? x.primary.map(groupLabel).join(', ') + (x.secondary.length ? ' · also ' + x.secondary.map(groupLabel).join(', ') : '') : 'Custom exercise'}</div>
   <div class="stats" style="margin:10px 0"><div class="stat"><div class="big">${fmt(e1(best))}</div><div class="mute">Best est. 1RM</div></div><div class="stat"><div class="big">${fmt(heavy.w)}</div><div class="mute">${`Heaviest (${state.units})`}</div></div><div class="stat"><div class="big">${fmt(bestVol.w * bestVol.r)}</div><div class="mute">Best set volume</div></div><div class="stat"><div class="big">${most.r}</div><div class="mute">Most reps</div></div></div>
   <h3 style="margin:8px 0 2px">Est. 1RM per session</h3><svg class="chart" id="exc"></svg>
   <h3 style="margin:12px 0 4px">Rep records</h3><div class="mute" style="font-size:13px">Heaviest weight for each rep count. Tap one to open that day.</div><div class="rmt">${Object.keys(
     rm,
   )
     .sort((a, b) => +a - +b)
     .map(
       r =>
         html`<button class="rmr" data-day=${rm[+r].d}><span>${`${r} rep${+r > 1 ? 's' : ''}`}</span><b>${fmt(rm[+r].w)}</b><span class="mute">${monthDayYear(rm[+r].d)}</span></button>`,
     )}</div>
   <div class="mute" style="font-size:13px;margin-top:6px">${`Best session volume: ${fmt(sessionVolMax)} ${state.units}`}</div>
   <h3 style="margin:12px 0 4px">History</h3>${ds
     .slice()
     .reverse()
     .slice(0, 30)
     .map(
       d =>
         html`<button class="hrow" data-day=${d}><span>${monthDayYear(d) + (state.days[d] && state.days[d].rt ? ' · ' + state.days[d].rt : '')}</span><span>${byDay[d].map(s => fmt(s.w) + '×' + s.r + (s.rir != null ? '@' + rirLabel(s.rir) : '')).join(', ')}</span></button>`,
     )}`);
  requestAnimationFrame(() =>
    chart($<SVGSVGElement & HTMLElement>('exc'), [{ pts: ds.map(d => ({ x: parseYmd(d).getTime(), y: Math.max(...byDay[d].map(e1)) })), c: 'var(--acc)' }]),
  );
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
