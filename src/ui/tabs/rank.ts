/** Rank tab: overall strength rank, ranked lifts, rank body map, profile form and FFMI. */
import { html } from 'lit-html';
import { parseYmd, toYmd } from '../../domain/dates';
import { bandOf, FFMI_BANDS, FFMI_COLORS, ffmiOf, leanNeededFor } from '../../domain/ffmi';
import { groupLabel } from '../../domain/muscles';
import { rankData, ROMAN, TIERS, tierColor, tierName, type RankResult } from '../../domain/rank';
import { LB_PER_KG } from '../../domain/standards';
import type { Profile, Sex } from '../../domain/types';
import { $, F, input, paint, store, toast } from '../app';
import { bodyMap } from '../components/BodyMap';
import { chart } from '../components/Chart';
import { fmt } from '../format';
import { draws } from './progress';

let windowDays = 180;
/** Rank window in days (0 = all time); the strength trend chart uses it too. */
export const rankWindow = () => windowDays;
let rankByGroup: Record<string, number> = {};

function renderProfile() {
  const P: Partial<Profile> = store.state.profile || {};
  input('psex').value = P.sex || '';
  input('pbw').value = String(P.bw || '');
  input('pbf').value = String(P.bf || '');
  if (store.state.units === 'kg') paint($('hin'), html`<input id="hcm" type="number" inputmode="decimal" placeholder="cm" aria-label="Height in cm" value=${P.h ? Math.round(P.h) : ''}>`);
  else {
    const tin = P.h ? Math.round(P.h / 2.54) : '';
    paint($('hin'), html`<input id="hft" type="number" inputmode="numeric" placeholder="ft" aria-label="Height feet" value=${tin !== '' ? Math.floor(tin / 12) : ''}><input id="hinch" type="number" inputmode="numeric" placeholder="in" aria-label="Height inches" value=${tin !== '' ? tin % 12 : ''}>`);
  }
}
export { renderProfile };

function saveProfileForm() {
  const sex = input('psex').value as Sex | '', bw = parseFloat(input('pbw').value);
  let h: number | null = null;
  if (store.state.units === 'kg') h = parseFloat(input('hcm').value) || null;
  else {
    const ft = parseFloat(input('hft').value) || 0, inch = parseFloat(input('hinch').value) || 0;
    h = (ft * 12 + inch) * 2.54 || null;
  }
  if (!sex || !(bw > 0)) return toast('Add sex and bodyweight');
  const bf = parseFloat(input('pbf').value) || null;
  if (bf != null && (bf < 2 || bf > 60)) return toast('Body fat should be between 2 and 60%');
  const today = toYmd(new Date());
  const log = ((store.state.profile && store.state.profile.log) || []).filter(e => e.d !== today);
  log.push({ d: today, bw, bf });
  store.saveProfile({ sex, bw, h, bf, log: log.slice(-200) });
  toast('Saved');
  renderRank();
}

function renderFFMI() {
  if (!F('ffmi')) return;
  const S = store.state;
  const P: Partial<Profile> = S.profile || {};
  const el = $('ffmi');
  if (!P.sex || !(P.bw! > 0) || !P.h || !(P.bf! > 0))
    return paint(el, html`<h2>Mass rank (FFMI)</h2><p class="mute" style="margin:0">Add your height and a body-fat estimate under "Your body" to see your fat-free mass index.</p>`);
  const sex = P.sex, bw = P.bw!, bf = P.bf!, hcm = P.h;
  const f = ffmiOf(bw, bf, hcm, S.units);
  const lo = ffmiOf(bw, Math.min(60, bf + 3), hcm, S.units).norm, hi = ffmiOf(bw, Math.max(2, bf - 3), hcm, S.units).norm;
  const { k } = bandOf(f.norm, sex);
  const B = FFMI_BANDS[sex];
  const toUnits = (x: number) => (S.units === 'kg' ? x : x * LB_PER_KG);
  const next = k < 5 ? B[k + 1] : null;
  const needLean = next ? leanNeededFor(next[0], hcm, f.lean) : 0;
  const log = (P.log || []).slice().sort((a, b) => (a.d < b.d ? -1 : 1));
  paint(el, html`<h2>Mass rank (FFMI)</h2><div class="rk"><div class="badge" style=${`background:${FFMI_COLORS[k]};font-size:30px`}>${f.norm.toFixed(1)}</div><div><div class="mute">Normalized FFMI</div><div class="big" style="font-size:30px">${B[k][1]}</div><div class="mute">${`Likely ${lo.toFixed(1)}–${hi.toFixed(1)} if your body fat is off by ±3 points`}</div></div></div>
  <div class="ladder" style="grid-template-columns:repeat(6,minmax(0,1fr))">${FFMI_COLORS.map((c, i) => html`<i class=${i <= k ? 'got' : ''} style=${`background:${c}`}></i>`)}</div>
  <div class="lnames">${B.slice(0, 6).map((b, i) => html`<span>${(i ? String(b[0]) : '<' + B[1][0]) + (i === 5 ? '+' : '')}</span>`)}</div>
  <div class="stats" style="margin-bottom:0"><div class="stat"><div class="big">${fmt(toUnits(f.lean))}</div><div class="mute">${`Lean mass (${S.units})`}</div></div><div class="stat"><div class="big">${fmt(toUnits(f.fat))}</div><div class="mute">${`Fat mass (${S.units})`}</div></div><div class="stat"><div class="big">${f.raw.toFixed(1)}</div><div class="mute">Raw FFMI</div></div>${next ? html`<div class="stat"><div class="big">${'+' + fmt(toUnits(Math.max(0, needLean)))}</div><div class="mute">${`Lean ${S.units} to ${next[1]}`}</div></div>` : ''}</div>
  ${log.length > 1 ? html`<div style="margin-top:12px"><b>FFMI over time</b></div><svg class="chart" id="cffmi"></svg>` : ''}
  <div class="mute" style="margin-top:8px">${`Bands are for ${sex === 'f' ? 'women' : 'men'} and assume a fairly lean body. At higher body fat, FFMI also counts some extra non-fat tissue that comes with carrying more weight.`}</div>`);
  if (log.length > 1) {
    const pts = log.filter(e => e.bf! > 0).map(e => ({ x: parseYmd(e.d).getTime(), y: +ffmiOf(e.bw, e.bf!, hcm, S.units).norm.toFixed(2) }));
    draws.ffmi = () => chart($<SVGSVGElement & HTMLElement>('cffmi'), [{ pts, c: 'var(--acc)' }]);
    draws.ffmi();
  }
}

function drawRankMap(scores: Record<string, number>) {
  rankByGroup = scores;
  const fill = (g: string) => (scores[g] != null ? tierColor(scores[g]) : 'var(--mz)');
  paint($('rfront'), bodyMap('front', fill));
  paint($('rback'), bodyMap('back', fill));
}

function heroExtras(R: RankResult, overall: number) {
  if (!F('focus')) return '';
  const groups = Object.entries(R.byGroup).sort((a, b) => a[1].score - b[1].score);
  const out: unknown[] = [];
  if (groups.length >= 3) {
    const [g, l] = groups[0];
    out.push(html`<div class="ins" style="border-top:1px solid var(--line);margin-top:12px"><span class="tag t-note">Focus</span><b>${groupLabel(g)}</b><p>${`${tierName(l.score)} via ${l.name}, your lowest-ranked muscle group, ${fmt(overall - l.score)} steps below your average. Raising it moves your overall rank the most.`}</p></div>`);
  }
  if (windowDays) {
    const daysLeft = (d: string) => windowDays - Math.round((Date.now() - parseYmd(d).getTime()) / 864e5);
    const soon = R.lifts.filter(l => daysLeft(l.date) <= 14 && R.byGroup[l.group] === l).map(l => ({ l, left: daysLeft(l.date) }));
    if (soon.length)
      out.push(html`<div class="ins"><span class="tag t-watch">Expiring</span><b>Bests leaving the window soon</b><p>${`${soon.map(x => x.l.name + ' (' + (x.left <= 0 ? 'today' : 'in ' + x.left + ' days') + ')').join(', ')}. When they drop out of the ${windowDays === 90 ? '3' : '6'}-month window, that muscle’s rank falls back to a more recent lift unless you match it again.`}</p></div>`);
  }
  return out;
}

export function renderRank() {
  const S = store.state;
  for (const u of document.querySelectorAll('.u')) u.textContent = S.units;
  $('rkm').textContent = 'Machine and cable lifts: ' + (S.rkM === false ? 'off' : 'on');
  $('rkh').textContent = 'Height adjustment: ' + (S.rkH === false ? 'off' : 'on');
  if (document.activeElement && !document.activeElement.closest('.prof')) renderProfile();
  else if (!$('hin').children.length) renderProfile();
  renderFFMI();
  const R = rankData(S, windowDays, Date.now());
  if (!R) {
    paint($('rkhero'), html`<h2>How strong are you?</h2><p class="mute" style="margin:0">Add your sex, bodyweight and height under "Your body" below. Then log any ranked lift: barbell basics, dumbbell presses and curls, or common machines.</p>`);
    paint($('rklist'), '');
    return drawRankMap({});
  }
  if (R.overall == null)
    paint($('rkhero'), html`<h2>No ranked lifts yet</h2><p class="mute" style="margin:0">Log a lift like bench, squat, a pulldown or a leg press in this window to get ranked.</p>`);
  else {
    const o = R.overall, s = Math.min(17, Math.floor(o)), c = tierColor(o);
    const counts: Record<string, number> = { High: 0, Medium: 0, Low: 0 };
    for (const g of Object.values(R.byGroup)) counts[g.confidence.level]++;
    const conf = Object.entries(counts).filter(x => x[1]).map(([k, v]) => v + ' ' + k.toLowerCase()).join(', ');
    paint($('rkhero'), html`<div class="rk"><div class="badge" style=${`background:${c}`}>${ROMAN[s % 3]}</div><div><div class="mute">Overall strength rank</div><div class="big" style="font-size:32px">${tierName(o)}</div><div class="mute">${`${Object.keys(R.byGroup).length} muscle groups · ${R.lifts.length} lifts · ${Math.round((o % 1) * 100)}% of the way to the next step`}</div><div class="mute cfw" style="font-size:13px">${`Confidence: ${conf} across the lifts counted`}</div></div></div>
    <div class="ladder">${Array.from({ length: 18 }, (_, i) => html`<i class=${i <= s ? 'got' : ''} style=${`background:${TIERS[Math.floor(i / 3)][1]}`}></i>`)}</div>
    <div class="lnames">${['Beginner', 'Novice', 'Interm.', 'Advanced', 'Elite', 'World Cl.'].map(t => html`<span>${t}</span>`)}</div>${heroExtras(R, o)}`);
  }
  paint($('rklist'), R.lifts.length
    ? R.lifts.map(l => {
        const k = Math.min(17, Math.floor(l.score)), tb = Math.floor(k / 3), nextB = l.bounds[Math.min(6, tb + 1)];
        const nextSub = l.bounds[tb] + ((l.bounds[tb + 1] - l.bounds[tb]) * ((k % 3) + 1)) / 3;
        const pct = (l.score % 1) * 100;
        return html`<div class="lift"><div class="top"><b class="exl" data-exname=${l.name}>${l.name}</b><span class="tier" style=${`color:${tierColor(l.score)}`}>${tierName(l.score)}</span></div>
    <div class="pbar"><span style=${`width:${l.score >= 17.99 ? 100 : pct}%;background:${tierColor(l.score)}`}></span></div>
    <div class="mute">${`Est. 1RM ${fmt(l.e1rm)} ${S.units}${l.kind === 'd' ? ' per dumbbell' : ''} · ${(l.e1rm / S.profile!.bw).toFixed(2)}× bodyweight${l.score < 17.99 ? (k % 3 === 2 ? ` · ${TIERS[Math.min(5, tb + 1)][0]} at ${fmt(nextB)}` : ` · ${tierName(k + 1)} at ${fmt(nextSub)}, ${TIERS[Math.min(5, tb + 1)][0]} at ${fmt(nextB)}`) : ''}`}</div><div class="mute cfw" style="font-size:13px;margin-top:2px"><span class=${`cf cf-${l.confidence.level}`}>${l.confidence.level + ' confidence'}</span>${' ' + l.confidence.why.join(' · ')}</div></div>`;
      })
    : html`<div class="mute">No ranked lifts in this window.</div>`);
  const scores: Record<string, number> = {};
  for (const g in R.byGroup) scores[g] = R.byGroup[g].score;
  drawRankMap(scores);
}

export function initRank() {
  paint($('rkw'), ([[90, 'Last 3 months'], [180, 'Last 6 months'], [0, 'All time']] as [number, string][]).map(([d, l]) => html`<button data-d=${d} class=${d === 180 ? 'on' : ''}>${l}</button>`));
  $('rkw').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    windowDays = +b.dataset.d!;
    for (const x of $('rkw').children) x.classList.toggle('on', x === b);
    renderRank();
  };
  $('rkm').onclick = () => { store.toggleRankMachines(); renderRank(); };
  $('rkh').onclick = () => { store.toggleRankHeight(); renderRank(); };
  paint($('leg6'), TIERS.map(([n, c]) => html`<span><i style=${`background:${c}`}></i>${n}</span>`));
  $('psave').onclick = saveProfileForm;
  for (const id of ['rfront', 'rback'])
    $(id).onclick = e => {
      const m = (e.target as SVGElement).dataset && (e.target as SVGElement).dataset.m;
      if (!m) return;
      const name = groupLabel(m);
      $('rtip').textContent = rankByGroup[m] != null ? name + ': ' + tierName(rankByGroup[m]) : name + ': no ranked lift in this window';
    };
}
