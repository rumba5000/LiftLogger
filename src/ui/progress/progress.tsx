/** Progress screen: insights, top movers, exercise charts and details, weekly cards, report, PR table. */
import { parseYmd, toYmd } from '../../domain/dates';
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
  type Mover,
  type SessionRow,
} from '../../domain/progress';
import { ROMAN, TIERS, tierName } from '../../domain/rank';
import { exerciseHistory } from '../../domain/sets';
import { GOAL_NAMES, statusAt } from '../../domain/status';
import type { LoggedSet } from '../../domain/types';
import { byId, isOn, paint, repo, setText, todayYmd, ui } from '../app/store';
import { chart, stackChart, type StackPart } from '../components/Chart';
import { fmt, monthDay, rirLabel } from '../format';
import { openDay } from '../log/log';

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

// ---------- insights ----------
export function renderInsights() {
  if (!isOn('insights')) return;
  const result = insights(repo.state, Date.now());
  if (result.need != null)
    return paint(
      'insights',
      <>
        <h2>Insights</h2>
        {result.prog != null ? (
          <>
            <div className="pbar" style={{ height: '10px' }}>
              <span style={{ width: `${result.prog * 100}%`, background: 'var(--acc2)' }}></span>
            </div>
            <p style={{ margin: '6px 0' }}>
              <b>{result.early}</b>
            </p>
          </>
        ) : null}
        <p className="mute" style={{ margin: '0' }}>
          {result.need}
        </p>
      </>,
    );
  const list = result.list;
  if (!list.length)
    return paint(
      'insights',
      <>
        <h2>Insights</h2>
        <p className="mute" style={{ margin: '0' }}>
          No notable multi-week patterns right now. Steady training looks like this.
        </p>
      </>,
    );
  const show = view.showAllInsights ? list : list.slice(0, 4);
  const sn = statusAt(repo.state.status, todayYmd());
  const ctx = sn.d
    ? `Context: ${GOAL_NAMES[sn.goal]}${sn.vac ? ', on vacation' : ''}${sn.fast ? ', fasting' : ''} since ${monthDay(sn.d)}. `
    : 'Set your status in Settings for better context. ';
  const toggle = () => {
    view.showAllInsights = !view.showAllInsights;
    renderInsights();
  };
  paint(
    'insights',
    <>
      <h2>Insights</h2>
      <div className="mute" style={{ margin: '-4px 0 6px' }}>
        {ctx + 'Multi-week patterns only. Treat them as leads to check, not verdicts.'}
      </div>
      {show.map((x, i) => (
        <div className="ins" key={i}>
          <span className={`tag t-${x.tone}`}>{x.tone === 'win' ? 'Win' : x.tone === 'watch' ? 'Watch' : 'Note'}</span>
          <b>{x.title}</b>
          <p>{x.text}</p>
        </div>
      ))}
      {list.length > 4 ? (
        <button id="insMore" style={{ marginTop: '8px', width: '100%' }} onClick={toggle}>
          {view.showAllInsights ? 'Show fewer' : 'Show all ' + list.length}
        </button>
      ) : null}
    </>,
  );
}

// ---------- 1RM details ----------
const setText_ = (s: LoggedSet) => (s.w ? `${fmt(s.w)}×${s.r}${s.rir != null ? ' @' + rirLabel(s.rir) : ''}` : `${s.r} reps`);
const signed = (v: number) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v));

function E1Summary({ rows, bodyweight }: { rows: SessionRow[]; bodyweight: boolean }) {
  if (!rows.length) return null;
  const { first: a, last: b, change, ratePct, hasTrend } = rowsSummary(rows);
  return (
    <div className="kv">
      <div>
        <span>Start</span>
        <b>{fmt(a.v)}</b>
        <small>{monthDay(a.d)}</small>
      </div>
      <div>
        <span>Now</span>
        <b>{fmt(b.v)}</b>
        <small>{monthDay(b.d)}</small>
      </div>
      <div>
        <span>Change</span>
        <b className={change >= 0 ? 'up' : 'down'}>{signed(change)}</b>
        <small>{bodyweight ? 'reps' : repo.state.units}</small>
      </div>
      <div>
        <span>Trend</span>
        <b className={ratePct >= 0 ? 'up' : 'down'}>{hasTrend ? (ratePct >= 0 ? '+' : '−') + Math.abs(ratePct).toFixed(1) + '%' : '–'}</b>
        <small>per week</small>
      </div>
    </div>
  );
}
function E1Detail({ r, bodyweight }: { r: SessionRow | undefined; bodyweight: boolean }) {
  if (!r) return null;
  const u = bodyweight ? '' : ` ${repo.state.units}`;
  return (
    <div className="pick">
      <div className="mute" style={{ fontSize: '13px' }}>
        {parseYmd(r.d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + (r.pr ? ' · ' : '')}
        {r.pr ? <span className="pr">PR</span> : null}
      </div>
      {'\n   '}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'baseline' }}>
        <b style={{ fontSize: '20px' }}>{setText_(r.t) + (bodyweight ? '' : ' → ' + fmt(r.v) + u)}</b>
        {r.delta != null ? (
          <span className={r.delta >= 0 ? 'up' : 'down'} style={{ fontWeight: '700' }}>
            {(r.delta >= 0 ? '▲ +' : '▼ −') + fmt(Math.abs(r.delta))}
          </span>
        ) : null}
      </div>
      {'\n   '}
      <div className="mute" style={{ fontSize: '14px' }}>
        {r.why + (bodyweight ? '' : `. Est. 1RM = weight × (1 + reps${r.t.rir != null ? ' + RIR' : ''} ÷ 30)`)}
      </div>
    </div>
  );
}
function E1List({ rows }: { rows: SessionRow[] }) {
  const list = rows.slice().reverse();
  const show = view.showAllSessions ? list : list.slice(0, 6);
  const toggle = () => {
    view.showAllSessions = !view.showAllSessions;
    renderProgress();
  };
  return (
    <>
      <div className="slist">
        {show.map(r => (
          <button className="srow" data-day={r.d} key={r.d}>
            <span className="sd">
              {monthDay(r.d) + (r.pr ? ' ' : '')}
              {r.pr ? <span className="pr">PR</span> : null}
            </span>
            <span className="st">{setText_(r.t)}</span>
            <span className="sv">{fmt(r.v)}</span>
            <span className={`sdl ${r.delta == null ? '' : r.delta >= 0 ? 'up' : 'down'}`}>{r.delta == null ? '' : signed(r.delta)}</span>
            <span className="sw2">{r.why}</span>
          </button>
        ))}
      </div>
      {list.length > 6 ? (
        <button id="e1all" style={{ width: '100%', marginTop: '6px' }} onClick={toggle}>
          {view.showAllSessions ? 'Show fewer' : 'Show all ' + list.length + ' sessions'}
        </button>
      ) : null}
    </>
  );
}

// ---------- cards ----------
function renderMovers() {
  const el = byId('movers');
  if (!isOn('movers')) return void (el.hidden = true);
  el.hidden = false;
  const { all, up, down } = topMovers(repo.state.days, Date.now());
  if (!all.length)
    return paint(
      'movers',
      <>
        <h2>Top movers</h2>
        <p className="mute" style={{ margin: '0' }}>
          Needs about 5 weeks of logs: it compares your best est. 1RM in the last 4 weeks with the 4 weeks before.
        </p>
      </>,
    );
  const row = (x: Mover) => (
    <button className="mv" data-mv={x.n} key={x.n}>
      <span>{x.n}</span>
      <span className="mute">{fmt(x.bt) + ' → ' + fmt(x.bn)}</span>
      <b className={x.ch >= 0 ? 'up' : 'down'}>{(x.ch >= 0 ? '▲ +' : '▼ −') + Math.abs(x.ch * 100).toFixed(1) + '%'}</b>
    </button>
  );
  paint(
    'movers',
    <>
      <h2>Top movers</h2>
      <div className="mute" style={{ margin: '-6px 0 6px', fontSize: '13px' }}>
        Best est. 1RM, last 4 weeks vs the 4 before
      </div>
      {up.length ? up.map(row) : <div className="mute">No lifts up yet.</div>}
      {down.length ? (
        <>
          <div className="mute" style={{ marginTop: '8px', fontSize: '13px' }}>
            Down
          </div>
          {down.map(row)}
        </>
      ) : null}
    </>,
  );
}

function renderRecords(h: ReturnType<typeof exerciseHistory>, n: string) {
  const el = byId('precs');
  if (!isOn('records') || !h[n] || !Math.max(...h[n].map(s => s.w))) return void (el.hidden = true);
  el.hidden = false;
  const rm = repRecords(h[n]);
  const best = Math.max(...h[n].map(s => estimateOneRm(s.w, s.r, s.rir)));
  paint(
    'precs',
    <>
      <h2>Records and training weights</h2>
      <div className="mute" style={{ fontSize: '13px' }}>
        Heaviest weight at each rep count. Tap one to open that day.
      </div>
      <div className="rmt">
        {Object.keys(rm)
          .sort((a, b) => +a - +b)
          .map(r => (
            <button className="rmr" data-day={rm[+r].d} key={r}>
              <span>{`${r} rep${+r > 1 ? 's' : ''}`}</span>
              <b>{fmt(rm[+r].w)}</b>
              <span className="mute">{monthDay(rm[+r].d)}</span>
            </button>
          ))}
      </div>
      {'\n  '}
      <h3 style={{ margin: '14px 0 4px' }}>{`% of est. 1RM (${fmt(best)} ${repo.state.units})`}</h3>
      <div className="pct">
        {TRAINING_PERCENTS.map(p => (
          <div key={p}>
            <span>{p + '%'}</span>
            <b>{fmt(trainingWeight(best, p))}</b>
            <small>{`≈${TYPICAL_REPS[p]} reps`}</small>
          </div>
        ))}
      </div>
      {'\n  '}
      <div className="mute" style={{ fontSize: '12px', marginTop: '6px' }}>
        Rounded to 2.5. Rep counts are typical reps to failure at that %, and vary by lift and person.
      </div>
    </>,
  );
}

const EFFORT_PARTS: StackPart[] = [
  { k: 'hard', l: 'Hard (RIR 0–3)', c: 'var(--grn)' },
  { k: 'easy', l: 'Easy (RIR 4+)', c: 'var(--org)' },
  { k: 'un', l: 'No RIR', c: '#48484a' },
  { k: 'warm', l: 'Warmup', c: '#6e6e73' },
];
function renderEffort(cut: string) {
  const el = byId('peffort');
  if (!isOn('effort')) return void (el.hidden = true);
  el.hidden = false;
  const weeks = effortWeeks(repo.state.days, cut, Date.now());
  draws.pef = () => stackChart('cef', weeks, EFFORT_PARTS);
  paint(
    'peffort .lg',
    <div className="legend" style={{ flexWrap: 'wrap' }}>
      {EFFORT_PARTS.map(p => (
        <span key={p.k}>
          <i style={{ background: p.c, height: '10px', width: '10px', borderRadius: '3px' }}></i>
          {p.l}
        </span>
      ))}
    </div>,
  );
  draws.pef();
}

function renderDistribution() {
  const el = byId('pdist');
  if (!isOn('dist')) return void (el.hidden = true);
  el.hidden = false;
  const { n, max, rows } = muscleDistribution(repo.state.days, view.rangeDays, Date.now());
  paint(
    'pdist .body',
    rows.length ? (
      rows.map(({ g, v, p }) => (
        <div className="drow" key={g}>
          <span>{groupLabel(g)}</span>
          <div className="dbar">
            <i style={{ width: `${(v / max) * 100}%`, background: 'var(--acc)' }}></i>
            <i style={{ width: `${(p / max) * 100}%`, background: 'var(--chart-gray)' }}></i>
          </div>
          <span className="n">
            {fmt(v)}
            <small>{' / ' + fmt(p)}</small>
          </span>
        </div>
      ))
    ) : (
      <div className="mute">No sets in these periods.</div>
    ),
  );
  setText('pdist .sub', `Sets per week: last ${n} days (pink) vs the ${n} days before (gray)`);
}

function renderBalance(cut: string) {
  const el = byId('pbal');
  if (!isOn('balance')) return void (el.hidden = true);
  el.hidden = false;
  const { pushPull, quadsHams, even } = balanceSeries(repo.state.days, cut, Date.now());
  draws.pbal = () =>
    chart(
      'cbal',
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
    'pbal .sub',
    <>
      {'Weekly ratio. 1.0 (gray) is even. Now: push:pull '}
      <b style={{ color: 'var(--acc2)' }}>{String(last(pushPull) ?? '–')}</b>
      {', quads:hams '}
      <b style={{ color: 'var(--org)' }}>{String(last(quadsHams) ?? '–')}</b>
    </>,
  );
}

function renderDuration(cut: string) {
  const el = byId('pdur');
  if (!isOn('duration')) return void (el.hidden = true);
  el.hidden = false;
  const { points, density } = durationSeries(repo.state.days, cut);
  draws.pdur = () => chart('cdur', [{ pts: points, c: 'var(--teal)', bar: 1 }], { zero: 1 });
  draws.pdur();
  const avg = (a: number[]) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0);
  paint(
    'pdur .sub',
    points.length ? (
      <>
        {'Average '}
        <b>{Math.round(avg(points.map(p => p.y))) + ' min'}</b>
        {' and '}
        <b>{fmt(avg(density))}</b>
        {` working sets per hour over ${points.length} session${points.length === 1 ? '' : 's'}. Estimated from when your first and last sets were logged, or from Start and Finish when you used them.`}
      </>
    ) : (
      'Shows once sessions have at least 3 logged sets with real timestamps.'
    ),
  );
}

function renderStrengthTrend(cut: string) {
  const el = byId('pstr');
  if (!isOn('strend') || !isOn('rank')) return void (el.hidden = true);
  el.hidden = false;
  const state = repo.state;
  if (!state.profile || !state.profile.sex) {
    setText('pstr .sub', 'Add your sex and bodyweight on the Rank tab to see this.');
    return paint('cstr', null);
  }
  const pts = strengthTrend(state, cut, ui.rankWindow || 180, Date.now());
  draws.pstr = () =>
    chart('cstr', [{ pts, c: 'var(--pur)' }], {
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
    'pstr .sub',
    pts.length ? (
      <>
        {'Overall rank by week, same method as the Rank tab. Now '}
        <b style={{ color: 'var(--pur)' }}>{tierName(l.y - 1)}</b>
        {(pts.length > 1
          ? `, ${l.y >= f.y ? 'up' : 'down'} ${fmt(Math.abs(l.y - f.y))} step${Math.abs(l.y - f.y) === 1 ? '' : 's'} since ${monthDay(toYmd(new Date(f.x)))}`
          : '') + '.'}
      </>
    ) : (
      'No ranked lifts in this range.'
    ),
  );
}

function renderReport() {
  const el = byId('prep');
  if (!isOn('report')) return void (el.hidden = true);
  el.hidden = false;
  const { label, cur: current, prev: previous, prs, topGains, topMuscle } = periodReport(repo.state.days, view.reportMode, view.reportOffset, Date.now());
  const delta = (v: number, p: number) =>
    p ? (
      <small className={v >= p ? 'up' : 'down'}>{`${v >= p ? '▲' : '▼'} ${Math.abs(Math.round((v / p - 1) * 100))}%`}</small>
    ) : (
      <small className="mute">–</small>
    );
  paint(
    'prep .body',
    <>
      <div className="rep-h">
        <button data-rp="1" aria-label="Earlier">
          ‹
        </button>
        <b>{label}</b>
        <button data-rp="-1" disabled={view.reportOffset === 0} aria-label="Later">
          ›
        </button>
      </div>
      {'\n   '}
      <div className="kv">
        <div>
          <span>Sessions</span>
          <b>{String(current.n)}</b>
          {delta(current.n, previous.n)}
        </div>
        <div>
          <span>Working sets</span>
          <b>{String(current.sets)}</b>
          {delta(current.sets, previous.sets)}
        </div>
        <div>
          <span>Volume</span>
          <b>{fmt(Math.round((current.vol / 1000) * 10) / 10) + 'k'}</b>
          {delta(current.vol, previous.vol)}
        </div>
        <div>
          <span>PRs</span>
          <b style={{ color: 'var(--org)' }}>{String(prs)}</b>
          <small className="mute">est. 1RM</small>
        </div>
      </div>
      {'\n   '}
      {topGains.length ? (
        <>
          <div className="mute" style={{ marginTop: '10px', fontSize: '13px' }}>
            Biggest gains
          </div>
          {topGains.map(([n, v]) => (
            <div className="mvs" key={n}>
              <span className="exl" data-exname={n}>
                {n}
              </span>
              <b className="up">{`+${fmt(v)} ${repo.state.units}`}</b>
            </div>
          ))}
        </>
      ) : null}
      {'\n   '}
      {topMuscle ? (
        <div className="mute" style={{ marginTop: '8px', fontSize: '14px' }}>
          {'Most trained: '}
          <b style={{ color: 'var(--ink)' }}>{groupLabel(topMuscle[0])}</b>
          {`, ${fmt(topMuscle[1])} sets`}
        </div>
      ) : null}
      {'\n   '}
      {current.n === 0 ? <p className="mute">No sessions in this period.</p> : null}
    </>,
  );
  for (const x of el.querySelectorAll<HTMLElement>('.chips button')) x.classList.toggle('on', x.dataset.rm === view.reportMode);
}

export function renderProgress() {
  renderInsights();
  const state = repo.state;
  const h = exerciseHistory(state.days);
  const names = exercisesByVolume(h);
  if (!names.length) {
    for (const id of ['movers', 'precs', 'peffort', 'pdist', 'pbal', 'pdur', 'pstr', 'prep']) byId(id).hidden = true;
    paint('e1box', null);
    paint('pex', <option>Log a set first</option>);
    paint('pstats', null);
    for (const c of ['c1', 'c2', 'c3']) chart(c, []);
    paint('prs', null);
    return;
  }
  if (!view.exercise || !h[view.exercise]) view.exercise = names[0];
  const ex = view.exercise;
  paint(
    'pex',
    names.map(n => <option key={n}>{n}</option>),
  );
  byId<HTMLSelectElement>('pex').value = ex;
  const cut = rangeCut(view.rangeDays, Date.now());
  const progress = exerciseProgress(h, ex, cut, state.units);
  const rows = progress.rows;
  if (view.selectedPoint == null || view.selectedPoint >= rows.length) view.selectedPoint = rows.length - 1;
  const detailsOn = isOn('e1x');
  draws.c1 = () =>
    chart(
      'c1',
      [
        ...(progress.bodyweight ? [] : [{ pts: progress.top, c: 'var(--acc2)' }]),
        ...(detailsOn && rows.length > 2 ? [{ pts: progress.average, c: '#fff', dash: 1, noDots: 1 }] : []),
        { pts: progress.best, c: 'var(--acc)', pick: detailsOn, marks: detailsOn ? rows.map(r => r.pr) : null },
      ],
      { sel: detailsOn ? view.selectedPoint : null },
    );
  if (detailsOn)
    paint(
      'e1box',
      <>
        <E1Summary rows={rows} bodyweight={progress.bodyweight} />
        <E1Detail r={rows[view.selectedPoint]} bodyweight={progress.bodyweight} />
        <E1List rows={rows} />
      </>,
    );
  setText('c1t', progress.bodyweight ? 'Best reps (bodyweight)' : 'Estimated 1RM');
  draws.c2 = () => chart('c2', [{ pts: progress.volume, c: 'var(--acc)', bar: 1 }], { zero: 1 });
  const weekly = weeklySets(state.days, cut);
  draws.c3 = () => chart('c3', [{ pts: weekly, c: 'var(--acc2)', bar: 1 }], { zero: 1 });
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
  const stats: [string, string, boolean][] = [
    [fmt(progress.allTimeBest), bw ? 'Best reps, one set' : 'All-time best e1RM (' + state.units + ')', false],
    [fmt(progress.heaviest), 'Heaviest set (' + state.units + ')', false],
    [(progress.change >= 0 ? '+' : '') + fmt(progress.change), (bw ? 'Rep' : 'e1RM') + ' change in range', progress.best.length > 1],
    [String(progress.inRange.length), 'Sessions in range', false],
  ];
  paint(
    'pstats',
    stats.map(([v, l, x], i) => (
      <div className="stat" key={i}>
        <div className="big">{v}</div>
        <div className="mute">{l}</div>
        {x ? (
          <span className={`d ${progress.change >= 0 ? 'up' : 'down'}`}>{`${progress.change >= 0 ? '▲' : '▼'} ${fmt(Math.abs(progress.changePct))}%`}</span>
        ) : null}
      </div>
    )),
  );
  paint(
    'prs',
    personalRecords(h, names).map(({ name, best: b, heaviest }) => (
      <tr key={name}>
        <td>
          <span className="exl" data-exname={name}>
            {name}
          </span>
        </td>
        <td className="n">{heaviest ? fmt(estimateOneRm(b.w, b.r, b.rir)) : b.r + ' reps'}</td>
        <td className="n">{heaviest ? fmt(heaviest) : 'BW'}</td>
        <td className="n">{parseYmd(b.d).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric', year: '2-digit' })}</td>
      </tr>
    )),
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
    'rng',
    RANGES.map(([d, l]) => (
      <button data-d={d} className={d === 90 ? 'on' : ''} key={d}>
        {l}
      </button>
    )),
  );
  byId('rng').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    view.rangeDays = +b.dataset.d!;
    view.selectedPoint = null;
    for (const x of byId('rng').children) x.classList.toggle('on', x === b);
    renderProgress();
  });
  byId('pex').addEventListener('change', () => {
    view.exercise = byId<HTMLSelectElement>('pex').value;
    view.selectedPoint = null;
    renderProgress();
  });
  byId('c1').addEventListener('click', e => {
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
    byId('pex').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  document.addEventListener('click', e => {
    const d = (e.target as HTMLElement).closest<HTMLElement>('#precs [data-day],#e1box [data-day]');
    if (d) openDay(d.dataset.day!);
  });
  byId('prep').addEventListener('click', e => {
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
    if (ui.tab === 'rank' && draws.ffmi && byId('cffmi')) draws.ffmi();
  }).observe(byId('c1'));
}
