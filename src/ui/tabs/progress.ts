/** Progress tab: insights, top movers, exercise charts and details, weekly cards, report, PR table. */
import { html } from 'lit-html';
import { parseYmd, toYmd } from '../../domain/dates';
import { GOAL_NAMES, statusAt } from '../../domain/status';
import { insights } from '../../domain/insights';
import { groupLabel } from '../../domain/muscles';
import { estimateOneRm } from '../../domain/oneRm';
import {
  balanceSeries,
  durationSeries,
  effortWeeks,
  exerciseProgress,
  exercisesByVolume,
  muscleDistribution,
  periodReport,
  personalRecords,
  rangeCut,
  repRecords,
  rowsSummary,
  strengthTrend,
  topMovers,
  TRAINING_PERCENTS,
  trainingWeight,
  TYPICAL_REPS,
  weeklySets,
  type SessionRow,
} from '../../domain/progress';
import { ROMAN, TIERS, tierName } from '../../domain/rank';
import { exerciseHistory } from '../../domain/sets';
import type { LoggedSet } from '../../domain/types';
import { $, isOn, paint, store, todayYmd, ui } from '../app';
import { chart, stackChart, type StackPart } from '../components/Chart';
import { fmt, monthDay, rirLabel } from '../format';
import { openDay } from './log';
import { rankWindow } from './rank';

const view = {
  exercise: null as string | null,
  rangeDays: 90,
  selectedPoint: null as number | null,
  showAllSessions: false,
  showAllInsights: false,
  reportMode: 'm' as 'm' | 'y',
  reportOffset: 0,
};
/** Chart redraws, re-run on resize. */
export const draws: Record<string, () => void> = {};
const svgEl = (id: string) => $<SVGSVGElement & HTMLElement>(id);

// ---------- insights ----------
export function renderInsights() {
  if (!isOn('insights')) return;
  const result = insights(store.state, Date.now());
  const el = $('insights');
  if (result.need != null) {
    return paint(
      el,
      html`<h2>Insights</h2>${result.prog != null ? html`<div class="pbar" style="height:10px"><span style=${`width:${result.prog * 100}%;background:var(--acc2)`}></span></div><p style="margin:6px 0"><b>${result.early}</b></p>` : ''}<p class="mute" style="margin:0">${result.need}</p>`,
    );
  }
  const list = result.list;
  if (!list.length)
    return paint(el, html`<h2>Insights</h2><p class="mute" style="margin:0">No notable multi-week patterns right now. Steady training looks like this.</p>`);
  const show = view.showAllInsights ? list : list.slice(0, 4);
  const sn = statusAt(store.state.status, todayYmd());
  const ctx = sn.d
    ? `Context: ${GOAL_NAMES[sn.goal]}${sn.vac ? ', on vacation' : ''}${sn.fast ? ', fasting' : ''} since ${monthDay(sn.d)}. `
    : 'Set your status in Settings for better context. ';
  paint(
    el,
    html`<h2>Insights</h2><div class="mute" style="margin:-4px 0 6px">${ctx + 'Multi-week patterns only. Treat them as leads to check, not verdicts.'}</div>${show.map(
      x =>
        html`<div class="ins"><span class=${`tag t-${x.tone}`}>${x.tone === 'win' ? 'Win' : x.tone === 'watch' ? 'Watch' : 'Note'}</span><b>${x.title}</b><p>${x.text}</p></div>`,
    )}${list.length > 4 ? html`<button id="insMore" style="margin-top:8px;width:100%">${view.showAllInsights ? 'Show fewer' : 'Show all ' + list.length}</button>` : ''}`,
  );
  const b = $('insMore');
  if (b)
    b.onclick = () => {
      view.showAllInsights = !view.showAllInsights;
      renderInsights();
    };
}

// ---------- 1RM details ----------
const setText = (s: LoggedSet) => (s.w ? `${fmt(s.w)}×${s.r}${s.rir != null ? ' @' + rirLabel(s.rir) : ''}` : `${s.r} reps`);
const signed = (v: number) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v));

function e1Summary(rows: SessionRow[], bodyweight: boolean) {
  if (!rows.length) return '';
  const { first: a, last: b, change, ratePct, hasTrend } = rowsSummary(rows);
  const unit = bodyweight ? 'reps' : store.state.units;
  return html`<div class="kv"><div><span>Start</span><b>${fmt(a.v)}</b><small>${monthDay(a.d)}</small></div><div><span>Now</span><b>${fmt(b.v)}</b><small>${monthDay(b.d)}</small></div><div><span>Change</span><b class=${change >= 0 ? 'up' : 'down'}>${signed(change)}</b><small>${unit}</small></div><div><span>Trend</span><b class=${ratePct >= 0 ? 'up' : 'down'}>${hasTrend ? (ratePct >= 0 ? '+' : '−') + Math.abs(ratePct).toFixed(1) + '%' : '–'}</b><small>per week</small></div></div>`;
}
function e1Detail(r: SessionRow | undefined, bodyweight: boolean) {
  if (!r) return '';
  const u = bodyweight ? '' : ` ${store.state.units}`;
  return html`<div class="pick"><div class="mute" style="font-size:13px">${parseYmd(r.d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + (r.pr ? ' · ' : '')}${r.pr ? html`<span class="pr">PR</span>` : ''}</div>
   <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font-size:20px">${setText(r.t) + (bodyweight ? '' : ' → ' + fmt(r.v) + u)}</b>${r.delta != null ? html`<span class=${r.delta >= 0 ? 'up' : 'down'} style="font-weight:700">${(r.delta >= 0 ? '▲ +' : '▼ −') + fmt(Math.abs(r.delta))}</span>` : ''}</div>
   <div class="mute" style="font-size:14px">${r.why + (bodyweight ? '' : `. Est. 1RM = weight × (1 + reps${r.t.rir != null ? ' + RIR' : ''} ÷ 30)`)}</div></div>`;
}
function e1List(rows: SessionRow[]) {
  const list = rows.slice().reverse();
  const show = view.showAllSessions ? list : list.slice(0, 6);
  return html`<div class="slist">${show.map(
    r =>
      html`<button class="srow" data-day=${r.d}><span class="sd">${monthDay(r.d) + (r.pr ? ' ' : '')}${r.pr ? html`<span class="pr">PR</span>` : ''}</span><span class="st">${setText(r.t)}</span><span class="sv">${fmt(r.v)}</span><span class=${`sdl ${r.delta == null ? '' : r.delta >= 0 ? 'up' : 'down'}`}>${r.delta == null ? '' : signed(r.delta)}</span><span class="sw2">${r.why}</span></button>`,
  )}</div>${list.length > 6 ? html`<button id="e1all" style="width:100%;margin-top:6px">${view.showAllSessions ? 'Show fewer' : 'Show all ' + list.length + ' sessions'}</button>` : ''}`;
}

// ---------- cards ----------
function renderMovers() {
  const el = $('movers');
  if (!isOn('movers')) return void (el.hidden = true);
  el.hidden = false;
  const { all, up, down } = topMovers(store.state.days, Date.now());
  if (!all.length)
    return paint(
      el,
      html`<h2>Top movers</h2><p class="mute" style="margin:0">Needs about 5 weeks of logs: it compares your best est. 1RM in the last 4 weeks with the 4 weeks before.</p>`,
    );
  const row = (x: (typeof all)[number]) =>
    html`<button class="mv" data-mv=${x.n}><span>${x.n}</span><span class="mute">${fmt(x.bt) + ' → ' + fmt(x.bn)}</span><b class=${x.ch >= 0 ? 'up' : 'down'}>${(x.ch >= 0 ? '▲ +' : '▼ −') + Math.abs(x.ch * 100).toFixed(1) + '%'}</b></button>`;
  paint(
    el,
    html`<h2>Top movers</h2><div class="mute" style="margin:-6px 0 6px;font-size:13px">Best est. 1RM, last 4 weeks vs the 4 before</div>${up.length ? up.map(row) : html`<div class="mute">No lifts up yet.</div>`}${down.length ? html`<div class="mute" style="margin-top:8px;font-size:13px">Down</div>${down.map(row)}` : ''}`,
  );
}

function renderRecords(h: ReturnType<typeof exerciseHistory>, n: string) {
  const el = $('precs');
  if (!isOn('records') || !h[n] || !Math.max(...h[n].map(s => s.w))) return void (el.hidden = true);
  el.hidden = false;
  const rm = repRecords(h[n]);
  const best = Math.max(...h[n].map(s => estimateOneRm(s.w, s.r, s.rir)));
  paint(
    el,
    html`<h2>Records and training weights</h2><div class="mute" style="font-size:13px">Heaviest weight at each rep count. Tap one to open that day.</div><div class="rmt">${Object.keys(
      rm,
    )
      .sort((a, b) => +a - +b)
      .map(
        r =>
          html`<button class="rmr" data-day=${rm[+r].d}><span>${`${r} rep${+r > 1 ? 's' : ''}`}</span><b>${fmt(rm[+r].w)}</b><span class="mute">${monthDay(rm[+r].d)}</span></button>`,
      )}</div>
  <h3 style="margin:14px 0 4px">${`% of est. 1RM (${fmt(best)} ${store.state.units})`}</h3><div class="pct">${TRAINING_PERCENTS.map(p => html`<div><span>${p + '%'}</span><b>${fmt(trainingWeight(best, p))}</b><small>${`≈${TYPICAL_REPS[p]} reps`}</small></div>`)}</div>
  <div class="mute" style="font-size:12px;margin-top:6px">Rounded to 2.5. Rep counts are typical reps to failure at that %, and vary by lift and person.</div>`,
  );
}

const legend = (parts: StackPart[]) =>
  html`<div class="legend" style="flex-wrap:wrap">${parts.map(p => html`<span><i style=${`background:${p.c};height:10px;width:10px;border-radius:3px`}></i>${p.l}</span>`)}</div>`;
const EFFORT_PARTS: StackPart[] = [
  { k: 'hard', l: 'Hard (RIR 0–3)', c: 'var(--grn)' },
  { k: 'easy', l: 'Easy (RIR 4+)', c: 'var(--org)' },
  { k: 'un', l: 'No RIR', c: '#48484a' },
  { k: 'warm', l: 'Warmup', c: '#6e6e73' },
];
function renderEffort(cut: string) {
  const el = $('peffort');
  if (!isOn('effort')) return void (el.hidden = true);
  el.hidden = false;
  const weeks = effortWeeks(store.state.days, cut, Date.now());
  draws.pef = () => stackChart(svgEl('cef'), weeks, EFFORT_PARTS);
  paint(el.querySelector('.lg')!, legend(EFFORT_PARTS));
  draws.pef();
}

function renderDistribution() {
  const el = $('pdist');
  if (!isOn('dist')) return void (el.hidden = true);
  el.hidden = false;
  const { n, max, rows } = muscleDistribution(store.state.days, view.rangeDays, Date.now());
  paint(
    el.querySelector('.body')!,
    rows.length
      ? rows.map(
          ({ g, v, p }) =>
            html`<div class="drow"><span>${groupLabel(g)}</span><div class="dbar"><i style=${`width:${(v / max) * 100}%;background:var(--acc)`}></i><i style=${`width:${(p / max) * 100}%;background:#636366`}></i></div><span class="n">${fmt(v)}<small>${' / ' + fmt(p)}</small></span></div>`,
        )
      : html`<div class="mute">No sets in these periods.</div>`,
  );
  el.querySelector('.sub')!.textContent = `Sets per week: last ${n} days (pink) vs the ${n} days before (gray)`;
}

function renderBalance(cut: string) {
  const el = $('pbal');
  if (!isOn('balance')) return void (el.hidden = true);
  el.hidden = false;
  const { pushPull, quadsHams, even } = balanceSeries(store.state.days, cut, Date.now());
  draws.pbal = () =>
    chart(
      svgEl('cbal'),
      [
        { pts: even, c: '#636366', noDots: 1, dash: 1 },
        { pts: pushPull, c: 'var(--acc2)' },
        { pts: quadsHams, c: 'var(--org)' },
      ],
      { zero: 1 },
    );
  draws.pbal();
  const last = (a: { y: number }[]) => (a.length ? a[a.length - 1].y : null);
  paint(
    el.querySelector('.sub')!,
    html`Weekly ratio. 1.0 (gray) is even. Now: push:pull <b style="color:var(--acc2)">${last(pushPull) ?? '–'}</b>, quads:hams <b style="color:var(--org)">${last(quadsHams) ?? '–'}</b>`,
  );
}

function renderDuration(cut: string) {
  const el = $('pdur');
  if (!isOn('duration')) return void (el.hidden = true);
  el.hidden = false;
  const { points, density } = durationSeries(store.state.days, cut);
  draws.pdur = () => chart(svgEl('cdur'), [{ pts: points, c: 'var(--teal)', bar: 1 }], { zero: 1 });
  draws.pdur();
  const avg = (a: number[]) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
  paint(
    el.querySelector('.sub')!,
    points.length
      ? html`Average <b>${Math.round(avg(points.map(p => p.y))) + ' min'}</b> and <b>${fmt(avg(density))}</b>${` working sets per hour over ${points.length} session${points.length === 1 ? '' : 's'}. Estimated from when your first and last sets were logged, or from Start and Finish when you used them.`}`
      : 'Shows once sessions have at least 3 logged sets with real timestamps.',
  );
}

function renderStrengthTrend(cut: string) {
  const el = $('pstr');
  if (!isOn('strend') || !isOn('rank')) return void (el.hidden = true);
  el.hidden = false;
  const state = store.state;
  if (!state.profile || !state.profile.sex) {
    el.querySelector('.sub')!.textContent = 'Add your sex and bodyweight on the Rank tab to see this.';
    return paint(svgEl('cstr'), '');
  }
  const pts = strengthTrend(state, cut, rankWindow() || 180, Date.now());
  draws.pstr = () =>
    chart(svgEl('cstr'), [{ pts, c: 'var(--pur)' }], {
      minSpan: 4,
      ylabel: v => {
        const s = Math.min(17, Math.max(0, Math.floor(v - 1)));
        return v < 1 ? '' : TIERS[Math.floor(s / 3)][0].slice(0, 3) + ' ' + ROMAN[s % 3];
      },
    });
  draws.pstr();
  const l = pts[pts.length - 1],
    f = pts[0];
  paint(
    el.querySelector('.sub')!,
    pts.length
      ? html`Overall rank by week, same method as the Rank tab. Now <b style="color:var(--pur)">${tierName(l.y - 1)}</b>${(pts.length > 1 ? `, ${l.y >= f.y ? 'up' : 'down'} ${fmt(Math.abs(l.y - f.y))} step${Math.abs(l.y - f.y) === 1 ? '' : 's'} since ${monthDay(toYmd(new Date(f.x)))}` : '') + '.'}`
      : 'No ranked lifts in this range.',
  );
}

function renderReport() {
  const el = $('prep');
  if (!isOn('report')) return void (el.hidden = true);
  el.hidden = false;
  const { label, cur: current, prev: previous, prs, topGains, topMuscle } = periodReport(store.state.days, view.reportMode, view.reportOffset, Date.now());
  const delta = (v: number, p: number) =>
    p
      ? html`<small class=${v >= p ? 'up' : 'down'}>${`${v >= p ? '▲' : '▼'} ${Math.abs(Math.round((v / p - 1) * 100))}%`}</small>`
      : html`<small class="mute">–</small>`;
  paint(
    el.querySelector('.body')!,
    html`<div class="rep-h"><button data-rp="1" aria-label="Earlier">‹</button><b>${label}</b><button data-rp="-1" ?disabled=${view.reportOffset === 0} aria-label="Later">›</button></div>
   <div class="kv"><div><span>Sessions</span><b>${current.n}</b>${delta(current.n, previous.n)}</div><div><span>Working sets</span><b>${current.sets}</b>${delta(current.sets, previous.sets)}</div><div><span>Volume</span><b>${fmt(Math.round((current.vol / 1000) * 10) / 10) + 'k'}</b>${delta(current.vol, previous.vol)}</div><div><span>PRs</span><b style="color:var(--org)">${prs}</b><small class="mute">est. 1RM</small></div></div>
   ${topGains.length ? html`<div class="mute" style="margin-top:10px;font-size:13px">Biggest gains</div>${topGains.map(([n, v]) => html`<div class="mvs"><span class="exl" data-exname=${n}>${n}</span><b class="up">${`+${fmt(v)} ${store.state.units}`}</b></div>`)}` : ''}
   ${topMuscle ? html`<div class="mute" style="margin-top:8px;font-size:14px">Most trained: <b style="color:var(--ink)">${groupLabel(topMuscle[0])}</b>${`, ${fmt(topMuscle[1])} sets`}</div>` : ''}
   ${current.n === 0 ? html`<p class="mute">No sessions in this period.</p>` : ''}`,
  );
  for (const x of el.querySelectorAll<HTMLElement>('.chips button')) x.classList.toggle('on', x.dataset.rm === view.reportMode);
}

export function renderProgress() {
  renderInsights();
  const state = store.state;
  const h = exerciseHistory(state.days);
  const names = exercisesByVolume(h);
  if (!names.length) {
    for (const id of ['movers', 'precs', 'peffort', 'pdist', 'pbal', 'pdur', 'pstr', 'prep']) $(id).hidden = true;
    paint($('e1box'), '');
    paint($('pex'), html`<option>Log a set first</option>`);
    paint($('pstats'), '');
    for (const c of ['c1', 'c2', 'c3']) chart(svgEl(c), []);
    paint($('prs'), '');
    return;
  }
  if (!view.exercise || !h[view.exercise]) view.exercise = names[0];
  const ex = view.exercise;
  paint(
    $('pex'),
    names.map(n => html`<option ?selected=${n === ex}>${n}</option>`),
  );
  const cut = rangeCut(view.rangeDays, Date.now());
  const progress = exerciseProgress(h, ex, cut, state.units);
  const rows = progress.rows;
  if (view.selectedPoint == null || view.selectedPoint >= rows.length) view.selectedPoint = rows.length - 1;
  const detailsOn = isOn('e1x');
  draws.c1 = () =>
    chart(
      svgEl('c1'),
      [
        ...(progress.bodyweight ? [] : [{ pts: progress.top, c: 'var(--acc2)' }]),
        ...(detailsOn && rows.length > 2 ? [{ pts: progress.average, c: '#fff', dash: 1, noDots: 1 }] : []),
        { pts: progress.best, c: 'var(--acc)', pick: detailsOn, marks: detailsOn ? rows.map(r => r.pr) : null },
      ],
      { sel: detailsOn ? view.selectedPoint : null },
    );
  if (detailsOn) {
    paint($('e1box'), html`${e1Summary(rows, progress.bodyweight)}${e1Detail(rows[view.selectedPoint], progress.bodyweight)}${e1List(rows)}`);
    const all = $('e1all');
    if (all)
      all.onclick = () => {
        view.showAllSessions = !view.showAllSessions;
        renderProgress();
      };
  }
  $('c1t').textContent = progress.bodyweight ? 'Best reps (bodyweight)' : 'Estimated 1RM';
  draws.c2 = () => chart(svgEl('c2'), [{ pts: progress.volume, c: 'var(--acc)', bar: 1 }], { zero: 1 });
  const weekly = weeklySets(state.days, cut);
  draws.c3 = () => chart(svgEl('c3'), [{ pts: weekly, c: 'var(--acc2)', bar: 1 }], { zero: 1 });
  draws.c1();
  draws.c2();
  draws.c3();
  renderMovers();
  renderRecords(h, ex);
  renderEffort(cut);
  renderDistribution();
  renderBalance(cut);
  renderDuration(cut);
  renderStrengthTrend(cut);
  renderReport();
  const bw = progress.bodyweight;
  const stats: [string | number, string, unknown][] = [
    [fmt(progress.allTimeBest), bw ? 'Best reps, one set' : 'All-time best e1RM (' + state.units + ')', ''],
    [fmt(progress.heaviest), 'Heaviest set (' + state.units + ')', ''],
    [
      (progress.change >= 0 ? '+' : '') + fmt(progress.change),
      (bw ? 'Rep' : 'e1RM') + ' change in range',
      progress.best.length > 1
        ? html`<span class=${`d ${progress.change >= 0 ? 'up' : 'down'}`}>${`${progress.change >= 0 ? '▲' : '▼'} ${fmt(Math.abs(progress.changePct))}%`}</span>`
        : '',
    ],
    [progress.inRange.length, 'Sessions in range', ''],
  ];
  paint(
    $('pstats'),
    stats.map(([v, l, x]) => html`<div class="stat"><div class="big">${v}</div><div class="mute">${l}</div>${x}</div>`),
  );
  paint(
    $('prs'),
    personalRecords(h, names).map(
      ({ name, best: b, heaviest }) =>
        html`<tr><td><span class="exl" data-exname=${name}>${name}</span></td><td class="n">${heaviest ? fmt(estimateOneRm(b.w, b.r, b.rir)) : b.r + ' reps'}</td><td class="n">${heaviest ? fmt(heaviest) : 'BW'}</td><td class="n">${parseYmd(b.d).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', year: '2-digit' })}</td></tr>`,
    ),
  );
}

const RANGES: [number, string][] = [
  [30, '1M'],
  [90, '3M'],
  [180, '6M'],
  [365, '1Y'],
  [0, 'All'],
];
export function initProgress() {
  paint(
    $('rng'),
    RANGES.map(([d, l]) => html`<button data-d=${d} class=${d === 90 ? 'on' : ''}>${l}</button>`),
  );
  $('rng').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    view.rangeDays = +b.dataset.d!;
    view.selectedPoint = null;
    for (const x of $('rng').children) x.classList.toggle('on', x === b);
    renderProgress();
  };
  $('pex').onchange = () => {
    view.exercise = $<HTMLSelectElement>('pex').value;
    view.selectedPoint = null;
    renderProgress();
  };
  $('c1').addEventListener('click', e => {
    const c = (e.target as Element).closest('[data-pi]');
    if (!c) return;
    view.selectedPoint = +c.getAttribute('data-pi')!;
    renderProgress();
  });
  document.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-mv]');
    if (!b) return;
    view.exercise = b.dataset.mv!;
    renderProgress();
    $('pex').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  document.addEventListener('click', e => {
    const d = (e.target as HTMLElement).closest<HTMLElement>('#precs [data-day],#e1box [data-day]');
    if (d) openDay(d.dataset.day!);
  });
  $('prep').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.rm) {
      view.reportMode = b.dataset.rm as 'm' | 'y';
      view.reportOffset = 0;
      renderReport();
    } else if (b.dataset.rp) {
      view.reportOffset = Math.max(0, view.reportOffset + +b.dataset.rp);
      renderReport();
    }
  });
  new ResizeObserver(() => {
    if (ui.tab === 'prog') for (const k of ['c1', 'c2', 'c3', 'pef', 'pbal', 'pdur', 'pstr']) draws[k] && draws[k]();
    if (ui.tab === 'rank' && draws.ffmi && $('cffmi')) draws.ffmi();
  }).observe($('c1'));
}
