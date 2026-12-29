/** Body screen: muscle heatmap (front/back) and sets per week by muscle. */
import { heatColor, muscleWeek, weeklyMuscleRate } from '../../domain/heatmap';
import { groupLabel, MUSCLE_GROUPS } from '../../domain/muscles';
import { byId, paint, repo, setText } from '../app/store';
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
  rate = weeklyMuscleRate(repo.state.days, windowDays, Date.now());
  const fill = (g: string) => heatColor(rate[g]);
  paint('front', bodyMap('front', fill));
  paint('back', bodyMap('back', fill));
  const max = Math.max(10, ...Object.values(rate));
  paint(
    'mlist',
    [...MUSCLE_GROUPS]
      .sort((a, b) => rate[b] - rate[a])
      .map(m => (
        <div className="mrow" key={m}>
          <span>{groupLabel(m)}</span>
          <div className="bar">
            <span style={{ width: `${(rate[m] / max) * 100}%`, background: heatColor(rate[m]) }}></span>
          </div>
          <span className="n">{fmt(rate[m])}</span>
        </div>
      )),
  );
  setText(
    'htip',
    windowDays === 3 ? 'Last 72 hours, scaled to a weekly rate: what is likely still recovering. Tap a muscle.' : 'Tap a muscle for its numbers.',
  );
}

export function initBody() {
  paint(
    'hw',
    WINDOWS.map(([d, l]) => (
      <button data-d={d} className={d === 7 ? 'on' : ''} key={d}>
        {l}
      </button>
    )),
  );
  byId('hw').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    windowDays = +b.dataset.d!;
    for (const x of byId('hw').children) x.classList.toggle('on', x === b);
    renderBody();
  });
  for (const id of ['front', 'back'])
    byId(id).addEventListener('click', e => {
      const m = (e.target as SVGElement).dataset && (e.target as SVGElement).dataset.m;
      if (!m) return;
      const a = muscleWeek(repo.state.days, m, 0, Date.now()),
        b = muscleWeek(repo.state.days, m, 1, Date.now());
      const top = Object.entries(a.by)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 3)
        .map(([n, v]) => n + ' ' + fmt(v))
        .join(', ');
      setText(
        'htip',
        `${groupLabel(m)}: ${fmt(rate[m])} sets/week over the last ${windowDays === 3 ? '72 hours' : windowDays + ' days'}. This week so far ${fmt(a.v)}, last week ${fmt(b.v)}.` +
          (top ? ` From: ${top}.` : ''),
      );
    });
}
