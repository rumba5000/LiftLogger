/** Rank screen: overall strength rank, ranked lifts, rank body map, profile form and FFMI. */
import { parseYmd, toYmd } from '../../domain/dates';
import { bandOf, FFMI_BANDS, FFMI_COLORS, ffmiOf, leanNeededFor } from '../../domain/ffmi';
import { groupLabel } from '../../domain/muscles';
import { rankData, ROMAN, TIERS, tierColor, tierName, type RankResult } from '../../domain/rank';
import { LB_PER_KG } from '../../domain/standards';
import type { Profile, Sex } from '../../domain/types';
import { toast } from '../app/frame';
import { byId, input, isOn, paint, repo, setText, ui } from '../app/store';
import { bodyMap } from '../components/BodyMap';
import { chart } from '../components/Chart';
import { Slot } from '../components/Slot';
import { fmt } from '../format';
import { draws } from '../progress/progress';

let rankByGroup: Record<string, number> = {};

export function renderProfile() {
  const profile: Partial<Profile> = repo.state.profile || {};
  input('psex').value = profile.sex || '';
  input('pbw').value = String(profile.bw || '');
  input('pbf').value = String(profile.bf || '');
  if (repo.state.units === 'kg')
    paint(
      'hin',
      <input
        id="hcm"
        type="number"
        inputMode="decimal"
        placeholder="cm"
        aria-label="Height in cm"
        defaultValue={profile.h ? String(Math.round(profile.h)) : ''}
      />,
    );
  else {
    const tin = profile.h ? Math.round(profile.h / 2.54) : null;
    paint(
      'hin',
      <>
        <input
          id="hft"
          type="number"
          inputMode="numeric"
          placeholder="ft"
          aria-label="Height feet"
          defaultValue={tin != null ? String(Math.floor(tin / 12)) : ''}
        />
        <input id="hinch" type="number" inputMode="numeric" placeholder="in" aria-label="Height inches" defaultValue={tin != null ? String(tin % 12) : ''} />
      </>,
    );
  }
}

function saveProfileForm() {
  const sex = input('psex').value as Sex | '',
    bw = parseFloat(input('pbw').value);
  let h: number | null = null;
  if (repo.state.units === 'kg') h = parseFloat(input('hcm').value) || null;
  else {
    const ft = parseFloat(input('hft').value) || 0,
      inch = parseFloat(input('hinch').value) || 0;
    h = (ft * 12 + inch) * 2.54 || null;
  }
  if (!sex || !(bw > 0)) return toast('Add sex and bodyweight');
  const bf = parseFloat(input('pbf').value) || null;
  if (bf != null && (bf < 2 || bf > 60)) return toast('Body fat should be between 2 and 60%');
  const today = toYmd(new Date());
  const log = ((repo.state.profile && repo.state.profile.log) || []).filter(e => e.d !== today);
  log.push({ d: today, bw, bf });
  void repo.saveProfile({ sex, bw, h, bf, log: log.slice(-200) });
  toast('Saved');
  renderRank();
}

function renderFFMI() {
  if (!isOn('ffmi')) return;
  const state = repo.state;
  const profile: Partial<Profile> = state.profile || {};
  if (!profile.sex || !(profile.bw! > 0) || !profile.h || !(profile.bf! > 0))
    return paint(
      'ffmi',
      <>
        <h2>Mass rank (FFMI)</h2>
        <p className="mute" style={{ margin: '0' }}>
          Add your height and a body-fat estimate under "Your body" to see your fat-free mass index.
        </p>
      </>,
    );
  const sex = profile.sex,
    bw = profile.bw!,
    bf = profile.bf!,
    hcm = profile.h;
  const f = ffmiOf(bw, bf, hcm, state.units);
  const lo = ffmiOf(bw, Math.min(60, bf + 3), hcm, state.units).norm,
    hi = ffmiOf(bw, Math.max(2, bf - 3), hcm, state.units).norm;
  const { k } = bandOf(f.norm, sex);
  const bands = FFMI_BANDS[sex];
  const toUnits = (x: number) => (state.units === 'kg' ? x : x * LB_PER_KG);
  const next = k < 5 ? bands[k + 1] : null;
  const needLean = next ? leanNeededFor(next[0], hcm, f.lean) : 0;
  const log = (profile.log || []).slice().sort((a, b) => (a.d < b.d ? -1 : 1));
  paint(
    'ffmi',
    <>
      <h2>Mass rank (FFMI)</h2>
      <div className="rk">
        <div className="badge" style={{ background: FFMI_COLORS[k], fontSize: '30px' }}>
          {f.norm.toFixed(1)}
        </div>
        <div>
          <div className="mute">Normalized FFMI</div>
          <div className="big" style={{ fontSize: '30px' }}>
            {bands[k][1]}
          </div>
          <div className="mute">{`Likely ${lo.toFixed(1)}–${hi.toFixed(1)} if your body fat is off by ±3 points`}</div>
        </div>
      </div>
      {'\n  '}
      <div className="ladder" style={{ gridTemplateColumns: 'repeat(6,minmax(0,1fr))' }}>
        {FFMI_COLORS.map((c, i) => (
          <i className={i <= k ? 'got' : ''} style={{ background: c }} key={i}></i>
        ))}
      </div>
      {'\n  '}
      <div className="lnames">
        {bands.slice(0, 6).map((b, i) => (
          <span key={i}>{(i ? String(b[0]) : '<' + bands[1][0]) + (i === 5 ? '+' : '')}</span>
        ))}
      </div>
      {'\n  '}
      <div className="stats" style={{ marginBottom: '0' }}>
        <div className="stat">
          <div className="big">{fmt(toUnits(f.lean))}</div>
          <div className="mute">{`Lean mass (${state.units})`}</div>
        </div>
        <div className="stat">
          <div className="big">{fmt(toUnits(f.fat))}</div>
          <div className="mute">{`Fat mass (${state.units})`}</div>
        </div>
        <div className="stat">
          <div className="big">{f.raw.toFixed(1)}</div>
          <div className="mute">Raw FFMI</div>
        </div>
        {next ? (
          <div className="stat">
            <div className="big">{'+' + fmt(toUnits(Math.max(0, needLean)))}</div>
            <div className="mute">{`Lean ${state.units} to ${next[1]}`}</div>
          </div>
        ) : null}
      </div>
      {'\n  '}
      {log.length > 1 ? (
        <>
          <div style={{ marginTop: '12px' }}>
            <b>FFMI over time</b>
          </div>
          <Slot id="cffmi" tag="svg" className="chart" />
        </>
      ) : null}
      {'\n  '}
      <div className="mute" style={{ marginTop: '8px' }}>
        {`Bands are for ${sex === 'f' ? 'women' : 'men'} and assume a fairly lean body. At higher body fat, FFMI also counts some extra non-fat tissue that comes with carrying more weight.`}
      </div>
    </>,
  );
  if (log.length > 1) {
    const pts = log.filter(e => e.bf! > 0).map(e => ({ x: parseYmd(e.d).getTime(), y: +ffmiOf(e.bw, e.bf!, hcm, state.units).norm.toFixed(2) }));
    draws.ffmi = () => chart('cffmi', [{ pts, c: 'var(--acc)' }]);
    draws.ffmi();
  }
}

function drawRankMap(scores: Record<string, number>) {
  rankByGroup = scores;
  const fill = (g: string) => (scores[g] != null ? tierColor(scores[g]) : 'var(--mz)');
  paint('rfront', bodyMap('front', fill));
  paint('rback', bodyMap('back', fill));
}

function HeroExtras({ result, overall }: { result: RankResult; overall: number }) {
  if (!isOn('focus')) return null;
  const groups = Object.entries(result.byGroup).sort((a, b) => a[1].score - b[1].score);
  const windowDays = ui.rankWindow;
  const daysLeft = (d: string) => windowDays - Math.round((Date.now() - parseYmd(d).getTime()) / 864e5);
  const soon = windowDays ? result.lifts.filter(l => daysLeft(l.date) <= 14 && result.byGroup[l.group] === l).map(l => ({ l, left: daysLeft(l.date) })) : [];
  return (
    <>
      {groups.length >= 3 ? (
        <div className="ins" style={{ borderTop: '1px solid var(--line)', marginTop: '12px' }}>
          <span className="tag t-note">Focus</span>
          <b>{groupLabel(groups[0][0])}</b>
          <p>{`${tierName(groups[0][1].score)} via ${groups[0][1].name}, your lowest-ranked muscle group, ${fmt(overall - groups[0][1].score)} steps below your average. Raising it moves your overall rank the most.`}</p>
        </div>
      ) : null}
      {soon.length ? (
        <div className="ins">
          <span className="tag t-watch">Expiring</span>
          <b>Bests leaving the window soon</b>
          <p>{`${soon.map(x => x.l.name + ' (' + (x.left <= 0 ? 'today' : 'in ' + x.left + ' days') + ')').join(', ')}. When they drop out of the ${windowDays === 90 ? '3' : '6'}-month window, that muscle’s rank falls back to a more recent lift unless you match it again.`}</p>
        </div>
      ) : null}
    </>
  );
}

export function renderRank() {
  const state = repo.state;
  setText('rkm', 'Machine and cable lifts: ' + (state.rkM === false ? 'off' : 'on'));
  setText('rkh', 'Height adjustment: ' + (state.rkH === false ? 'off' : 'on'));
  if (document.activeElement && !document.activeElement.closest('.prof')) renderProfile();
  else if (!byId('hin').children.length) renderProfile();
  renderFFMI();
  const result = rankData(state, ui.rankWindow, Date.now());
  if (!result) {
    paint(
      'rkhero',
      <>
        <h2>How strong are you?</h2>
        <p className="mute" style={{ margin: '0' }}>
          Add your sex, bodyweight and height under "Your body" below. Then log any ranked lift: barbell basics, dumbbell presses and curls, or common machines.
        </p>
      </>,
    );
    paint('rklist', null);
    return drawRankMap({});
  }
  if (result.overall == null)
    paint(
      'rkhero',
      <>
        <h2>No ranked lifts yet</h2>
        <p className="mute" style={{ margin: '0' }}>
          Log a lift like bench, squat, a pulldown or a leg press in this window to get ranked.
        </p>
      </>,
    );
  else {
    const o = result.overall,
      s = Math.min(17, Math.floor(o)),
      c = tierColor(o);
    const counts: Record<string, number> = { High: 0, Medium: 0, Low: 0 };
    for (const g of Object.values(result.byGroup)) counts[g.confidence.level]++;
    const conf = Object.entries(counts)
      .filter(x => x[1])
      .map(([k, v]) => v + ' ' + k.toLowerCase())
      .join(', ');
    paint(
      'rkhero',
      <>
        <div className="rk">
          <div className="badge" style={{ background: c }}>
            {ROMAN[s % 3]}
          </div>
          <div>
            <div className="mute">Overall strength rank</div>
            <div className="big" style={{ fontSize: '32px' }}>
              {tierName(o)}
            </div>
            <div className="mute">{`${Object.keys(result.byGroup).length} muscle groups · ${result.lifts.length} lifts · ${Math.round((o % 1) * 100)}% of the way to the next step`}</div>
            <div className="mute cfw" style={{ fontSize: '13px' }}>{`Confidence: ${conf} across the lifts counted`}</div>
          </div>
        </div>
        {'\n    '}
        <div className="ladder">
          {Array.from({ length: 18 }, (_, i) => (
            <i className={i <= s ? 'got' : ''} style={{ background: TIERS[Math.floor(i / 3)][1] }} key={i}></i>
          ))}
        </div>
        {'\n    '}
        <div className="lnames">
          {['Beginner', 'Novice', 'Interm.', 'Advanced', 'Elite', 'World Cl.'].map(t => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <HeroExtras result={result} overall={o} />
      </>,
    );
  }
  paint(
    'rklist',
    result.lifts.length ? (
      result.lifts.map(l => {
        const k = Math.min(17, Math.floor(l.score)),
          tb = Math.floor(k / 3),
          nextB = l.bounds[Math.min(6, tb + 1)];
        const nextSub = l.bounds[tb] + ((l.bounds[tb + 1] - l.bounds[tb]) * ((k % 3) + 1)) / 3;
        const pct = (l.score % 1) * 100;
        return (
          <div className="lift" key={l.name}>
            <div className="top">
              <b className="exl" data-exname={l.name}>
                {l.name}
              </b>
              <span className="tier" style={{ color: tierColor(l.score) }}>
                {tierName(l.score)}
              </span>
            </div>
            {'\n    '}
            <div className="pbar">
              <span style={{ width: `${l.score >= 17.99 ? 100 : pct}%`, background: tierColor(l.score) }}></span>
            </div>
            {'\n    '}
            <div className="mute">{`Est. 1RM ${fmt(l.e1rm)} ${state.units}${l.kind === 'd' ? ' per dumbbell' : ''} · ${(l.e1rm / state.profile!.bw).toFixed(2)}× bodyweight${
              l.score < 17.99
                ? k % 3 === 2
                  ? ` · ${TIERS[Math.min(5, tb + 1)][0]} at ${fmt(nextB)}`
                  : ` · ${tierName(k + 1)} at ${fmt(nextSub)}, ${TIERS[Math.min(5, tb + 1)][0]} at ${fmt(nextB)}`
                : ''
            }`}</div>
            <div className="mute cfw" style={{ fontSize: '13px', marginTop: '2px' }}>
              <span className={`cf cf-${l.confidence.level}`}>{l.confidence.level + ' confidence'}</span>
              {' ' + l.confidence.why.join(' · ')}
            </div>
          </div>
        );
      })
    ) : (
      <div className="mute">No ranked lifts in this window.</div>
    ),
  );
  const scores: Record<string, number> = {};
  for (const g in result.byGroup) scores[g] = result.byGroup[g].score;
  drawRankMap(scores);
}

export function initRank() {
  paint(
    'rkw',
    (
      [
        [90, 'Last 3 months'],
        [180, 'Last 6 months'],
        [0, 'All time'],
      ] as [number, string][]
    ).map(([d, l]) => (
      <button data-d={d} className={d === 180 ? 'on' : ''} key={d}>
        {l}
      </button>
    )),
  );
  byId('rkw').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    ui.rankWindow = +b.dataset.d!;
    for (const x of byId('rkw').children) x.classList.toggle('on', x === b);
    renderRank();
  });
  byId('rkm').addEventListener('click', () => {
    void repo.savePreferences({ rkM: repo.state.rkM === false });
    renderRank();
  });
  byId('rkh').addEventListener('click', () => {
    void repo.savePreferences({ rkH: repo.state.rkH === false });
    renderRank();
  });
  paint(
    'leg6',
    TIERS.map(([n, c]) => (
      <span key={n}>
        <i style={{ background: c }}></i>
        {n}
      </span>
    )),
  );
  byId('psave').addEventListener('click', saveProfileForm);
  for (const id of ['rfront', 'rback'])
    byId(id).addEventListener('click', e => {
      const m = (e.target as SVGElement).dataset && (e.target as SVGElement).dataset.m;
      if (!m) return;
      const name = groupLabel(m);
      setText('rtip', rankByGroup[m] != null ? name + ': ' + tierName(rankByGroup[m]) : name + ': no ranked lift in this window');
    });
}
