/** Body tab: muscle heatmap (front/back) and sets per week by muscle. */
import { html } from 'lit-html';
import { heatColor, muscleWeek, weeklyMuscleRate } from '../../domain/heatmap';
import { groupLabel, MUSCLE_GROUPS } from '../../domain/muscles';
import { $, paint, store } from '../app';
import { bodyMap } from '../components/BodyMap';
import { fmt } from '../format';

const WINDOWS: [number, string][] = [
  [3, '72 h'],
  [7, '7 days'],
  [14, '14 days'],
  [30, '30 days'],
];
let windowDays = 7;
let rate: Record<string, number> = {};

export function renderBody() {
  rate = weeklyMuscleRate(store.state.days, windowDays, Date.now());
  const fill = (g: string) => heatColor(rate[g]);
  paint($('front'), bodyMap('front', fill));
  paint($('back'), bodyMap('back', fill));
  const max = Math.max(10, ...Object.values(rate));
  paint(
    $('mlist'),
    [...MUSCLE_GROUPS]
      .sort((a, b) => rate[b] - rate[a])
      .map(
        m =>
          html`<div class="mrow"><span>${groupLabel(m)}</span><div class="bar"><span style=${`width:${(rate[m] / max) * 100}%;background:${heatColor(rate[m])}`}></span></div><span class="n">${fmt(rate[m])}</span></div>`,
      ),
  );
  $('htip').textContent =
    windowDays === 3 ? 'Last 72 hours, scaled to a weekly rate: what is likely still recovering. Tap a muscle.' : 'Tap a muscle for its numbers.';
}

export function initBody() {
  paint(
    $('hw'),
    WINDOWS.map(([d, l]) => html`<button data-d=${d} class=${d === 7 ? 'on' : ''}>${l}</button>`),
  );
  $('hw').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    windowDays = +b.dataset.d!;
    for (const x of $('hw').children) x.classList.toggle('on', x === b);
    renderBody();
  };
  for (const id of ['front', 'back'])
    $(id).onclick = e => {
      const m = (e.target as SVGElement).dataset && (e.target as SVGElement).dataset.m;
      if (!m) return;
      const a = muscleWeek(store.state.days, m, 0, Date.now()),
        b = muscleWeek(store.state.days, m, 1, Date.now());
      const top = Object.entries(a.by)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 3)
        .map(([n, v]) => n + ' ' + fmt(v))
        .join(', ');
      $('htip').textContent =
        `${groupLabel(m)}: ${fmt(rate[m])} sets/week over the last ${windowDays === 3 ? '72 hours' : windowDays + ' days'}. This week so far ${fmt(a.v)}, last week ${fmt(b.v)}.` +
        (top ? ` From: ${top}.` : '');
    };
}
