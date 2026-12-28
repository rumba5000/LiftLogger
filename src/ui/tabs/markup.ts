/** Static markup, copied verbatim from legacy/index.html. Dynamic content is rendered into the ids inside. */
import { html } from 'lit-html';

/** Month grid header (shown on the Log tab). */
export const headerMarkup = html`<header id="hdr"><div class="wrap">
  <div class="row"><div><div class="mute" style="color:#9a9ca3">Show-up grid</div><h1 id="mlabel">This month</h1></div>
  <div class="mnav"><button id="mprev" aria-label="Previous month">‹</button><button id="mtoday" style="padding:0 12px;font-size:14px">Today</button><button id="mnext" aria-label="Next month">›</button></div></div>
  <div id="grid" role="grid" aria-label="Training days this month"></div>
  <div class="streak"><div><b id="sDays">0</b><span>days this month</span></div><div><b id="sStreak">0</b><span>week streak</span></div><div><b id="sTotal">0</b><span>sessions all-time</span></div></div>
</div></header>`;

/** Log tab. */
export const logMarkup = html`<section id="tab-log">
  <div class="daybar"><button id="dprev" aria-label="Previous day">‹</button><input type="date" id="day" aria-label="Workout date"><button id="dnext" aria-label="Next day">›</button><button id="todayBtn">Today</button></div>
  <div id="pastbar" class="pickmode" hidden style="margin-top:10px;background:var(--acc2)"><span id="pastt"></span><button id="pastx">Back to today</button></div>
  <div class="card" id="rcard">
    <div class="rtop"><h2>Routines</h2><button id="redit" style="min-height:36px">Edit</button></div>
    <div class="chips" id="rchips"></div>
    <div class="mute" id="rhint"></div>
    <div id="sessbar"></div>
    <div id="rbody"></div>
  </div>
  <div class="card">
    <div id="pm" class="pickmode" hidden><span id="pmt"></span><button id="pmx">Cancel</button></div><h2 id="addh">Add a single set</h2>
    <input id="q" type="search" placeholder="Search 760+ exercises (e.g. bench, curl)" autocomplete="off" aria-label="Search exercises">
    <div class="chips" id="eqf" style="margin-top:8px"></div>
    <div id="results"></div>
    <div id="picked" hidden>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px"><b id="pname"></b><button id="unpick" style="min-height:36px">Change</button></div>
      <div class="mute" id="pmus"></div>
      <div class="entry"><div><label for="w">Weight (<span class="u">lb</span>)</label><input id="w" type="number" inputmode="decimal" step="any"></div><div><label for="r">Reps</label><input id="r" type="number" inputmode="numeric"></div><div id="rqcol"><label for="rq">RIR</label><span id="rqw"></span></div><div style="align-self:end"><button class="pri" id="add">Add</button></div></div>
      <div class="types" id="stypes" role="group" aria-label="Set type"><button data-t="n" class="on">Working</button><button data-t="w">Warmup</button><button data-t="d">Drop</button><button data-t="f">Failure</button></div>
      <details class="rirhelp"><summary style="min-height:32px">What is RIR?</summary>Reps in reserve: how many more clean reps you could have done when you stopped. 0 means you couldn’t do another. It’s an estimate, and people tend to guess too high when they’re far from failure, so it gets more accurate as you get closer. Leave it blank if unsure. Warmup sets stay in your log but don’t count toward set totals, the heatmap, effort stats or PRs. Drop and failure sets count as working sets.</details>
      <div class="last" id="last"></div>
    </div>
  </div>
  <div id="daylog"></div>
</section>`;

/** Progress tab. */
export const progressMarkup = html`<section id="tab-prog" hidden>
  <div class="card" id="insights"></div>
  <div class="card" id="movers"></div>
  <div class="card"><label class="mute" for="pex">Exercise</label><select id="pex"></select>
  <div class="chips" id="rng" style="margin-top:10px"></div></div>
  <div class="stats" id="pstats"></div>
  <div class="card"><h2 id="c1t">Estimated 1RM</h2><svg class="chart" id="c1"></svg>
  <div class="legend"><span><i style="background:var(--acc)"></i>Est. 1RM (Epley)</span><span><i style="background:var(--acc2)"></i>Top set weight</span><span class="e1x"><i style="background:#fff;opacity:.6"></i>3-session average</span><span class="e1x"><i style="background:var(--org)"></i>PR</span></div>
  <div id="e1box" class="e1x"></div></div>
  <div class="card" id="precs"></div>
  <div class="card"><h2>Volume per session</h2><div class="mute">Weight × reps for this exercise</div><svg class="chart" id="c2"></svg></div>
  <div class="card"><h2>Weekly sets, all lifts</h2><svg class="chart" id="c3"></svg></div>
  <div class="card" id="peffort"><h2>Effort mix</h2><div class="mute" style="font-size:13px">Sets per week by how close to failure you logged them</div><svg class="chart" id="cef" style="height:200px"></svg><div class="lg"></div></div>
  <div class="card" id="pdist"><h2>Muscle distribution</h2><div class="mute sub" style="font-size:13px"></div><div class="body" style="margin-top:8px"></div></div>
  <div class="card" id="pbal"><h2>Balance over time</h2><div class="mute sub" style="font-size:13px"></div><svg class="chart" id="cbal"></svg><div class="legend"><span><i style="background:var(--acc2)"></i>Push : pull</span><span><i style="background:var(--org)"></i>Quads : hamstrings</span></div></div>
  <div class="card" id="pdur"><h2>Workout duration</h2><div class="mute sub" style="font-size:13px"></div><svg class="chart" id="cdur"></svg></div>
  <div class="card" id="pstr"><h2>Strength rank over time</h2><div class="mute sub" style="font-size:13px"></div><svg class="chart" id="cstr"></svg></div>
  <div class="card" id="prep"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="margin:0">Report</h2><div class="chips"><button data-rm="m">Month</button><button data-rm="y">Year</button></div></div><div class="body" style="margin-top:10px"></div></div>
  <div class="card"><h2>Personal records</h2><div class="scroll"><table><thead><tr><th>Exercise</th><th style="text-align:right">Best e1RM</th><th style="text-align:right">Heaviest</th><th style="text-align:right">Date</th></tr></thead><tbody id="prs"></tbody></table></div></div>
</section>`;

/** Body tab. */
export const bodyMarkup = html`<section id="tab-body" hidden>
  <div class="card">
    <h2>Muscle heatmap</h2>
    <div class="chips" id="hw"></div>
    <div class="mute" id="htip" style="margin:10px 0 4px">Tap a muscle for its numbers.</div>
    <div class="bodies"><div><svg id="front" viewBox="0 0 200 400" role="img" aria-label="Front body map"></svg><div class="lbl">Front</div></div><div><svg id="back" viewBox="0 0 200 400" role="img" aria-label="Back body map"></svg><div class="lbl">Back</div></div></div>
    <div class="scale"><span>Sets/week:</span><i style="background:var(--mz);outline:1px solid var(--line)"></i>0<i style="background:var(--h1)"></i>3<i style="background:var(--h2)"></i>6<i style="background:var(--h3)"></i>10<i style="background:var(--h4)"></i>15+</div>
    <div class="mute" style="margin-top:6px">Primary muscle = 1 set, helper muscle = ½ set. Tags start from the exercise database, then get refined by movement: presses vs raises vs rear-delt work, rows vs pulldowns, and helpers the database leaves out.</div>
  </div>
  <div class="card"><h2>Sets per week by muscle</h2><div id="mlist"></div></div>
</section>`;

/** Rank tab. */
export const rankMarkup = html`<section id="tab-rank" hidden>
  <div class="card" id="rkhero"></div>
  <div class="card" id="ffmi"></div>
  <div class="card"><h2>Rank by muscle</h2>
    <div class="bodies"><div><svg id="rfront" viewBox="0 0 200 400" role="img" aria-label="Front strength rank map"></svg><div class="lbl">Front</div></div><div><svg id="rback" viewBox="0 0 200 400" role="img" aria-label="Back strength rank map"></svg><div class="lbl">Back</div></div></div>
    <div class="leg6" id="leg6"></div><div class="mute" id="rtip" style="margin-top:6px">Tap a muscle. Gray means no ranked lift yet.</div></div>
  <div class="card"><div class="rtop"><h2 style="margin:0">Ranked lifts</h2></div>
    <div class="chips" id="rkw" style="margin:10px 0"></div>
    <div class="chips" style="margin-bottom:6px"><button id="rkm">Machine and cable lifts: on</button><button id="rkh">Height adjustment: on</button></div>
    <div id="rklist"></div></div>
  <div class="card"><h2>Your body</h2>
    <div class="prof">
      <div><label for="psex">Sex</label><select id="psex"><option value="">Choose</option><option value="m">Male</option><option value="f">Female</option></select></div>
      <div><label for="pbw">Bodyweight (<span class="u">lb</span>)</label><input id="pbw" type="number" inputmode="decimal" step="any"></div>
      <div><label>Height</label><div class="hin" id="hin"></div></div>
      <div><label for="pbf">Body fat % (for FFMI)</label><input id="pbf" type="number" inputmode="decimal" step="any" placeholder="e.g. 15"></div>
    </div>
    <div class="mute" style="margin-top:8px">Saving also adds today's weight and body fat to your FFMI history.</div>
    <button class="pri" id="psave" style="margin-top:12px">Save</button>
  </div>
  <div class="card"><h2>How the ranking works</h2>
    <p class="mute" style="margin:0">Strength: six tiers, each with levels I, II and III, giving 18 steps. Mass: six FFMI bands.</p>
    <details><summary>The score</summary><p>Each ranked lift uses your best estimated 1RM in the chosen window. The app compares it with five standards for your sex, scaled to your bodyweight (and height if the adjustment is on): Beginner, Novice, Intermediate, Advanced and Elite. Their spacing follows public lifter data. Roughly, Novice beats about 20% of people who lift, Intermediate about half, Advanced about 80% and Elite about 95%. World Class sits one more Advanced-to-Elite gap above Elite. Each tier is cut into three equal steps.</p><p>Each muscle group takes the score of its best ranked lift. Your overall rank is the average across muscle groups, so one strong lift can't carry the rest.</p></details>
    <details><summary>Why bodyweight isn't simply divided out</summary><p>Strength comes from muscle cross-section, which grows roughly with mass^(2/3), while bodyweight grows with mass^1. Dividing by bodyweight therefore penalizes heavier lifters. These standards scale with bodyweight^0.67, the exponent from geometric similarity. The NSCA recommends it for comparing lifters. Competition data fits exponents from about 0.45 to above 0.67 depending on the lift and sample, so this is a convention rather than a law.</p></details>
    <details><summary>Height, and the disagreement about it</summary><p>At the same bodyweight, a taller lifter has longer bones. With the same muscle mass spread over more length, cross-section is smaller, and the lever arms are longer. Stronger By Science reports elite totals scaling with fat-free mass per centimeter. On that view, a taller lifter at a given weight should be expected to lift a bit less. Others, such as Vanderburgh's allometric tables, found no useful height effect once bodyweight is accounted for. Taller people at the same weight are also often leaner, which pulls the other way. The adjustment here is deliberately small: thresholds shift by the square root of reference height over your height, capped at ±8%. Turn it off to see the bodyweight-only rank.</p></details>
    <details><summary>FFMI: mass rank</summary><p>Fat-free mass index is lean mass divided by height squared: lean kg ÷ m². Dividing by height² lets people of different heights be compared. But lean mass grows a bit faster than height², so tall people still score slightly high. Kouri and colleagues (1995) added a correction to 1.8 m: FFMI + 6.3 × (1.8 − height), the coefficient printed in their abstract. Many calculators use 6.1 instead, and its source is unclear. The difference is a few hundredths of a point at most heights. The tiers use that normalized number.</p><p>The famous "natural limit" of 25 comes from the same study: no drug-free lifter in it exceeded about 25. It's a sample ceiling, not a biological law. The sample was small, and later studies of athletes such as college football players found some above it. Treat 25+ as rare, not as proof of anything.</p><p>Your body-fat estimate is the weakest input. Each body-fat point moves lean mass by 1% of your weight, so a typical ±3-point error from a smart scale or mirror check moves FFMI by roughly ±0.7. The card shows that range.</p></details>
    <details><summary>What's rough</summary><p>Lifts marked "checked" are set against public community standards: Strength Level's user-logged lifts and Fitness Volt's model. Their "Intermediate" means a typical person who logs lifts on a strength site, which is much stronger than the average man who doesn't train. Lifts marked "standard is an estimate" have no public standard I could verify, and single-leg extension is scaled from the two-leg version.</p><p>Machine and cable numbers depend on the brand, because pulley ratios, cams and lever arms change what the number on the stack means. Est. 1RM uses Epley. The number of reps people can do at a given % of their max differs a lot between exercises, and isolation and machine lifts usually allow more. Estimates from sets of 10+ reps on those tend to run high.</p><p>Dumbbell lifts are counted per dumbbell. Plate-loaded machines count only the plates you added.</p></details>
  </div>
</section>`;

/** Settings tab. */
export const settingsMarkup = html`<section id="tab-more" hidden>
  <div class="card"><h2>Status</h2><p class="mute" style="margin-top:0">Context for Insights. Each change is saved with a date, so old patterns are read against what applied at the time.</p>
    <div class="mute" style="margin-bottom:4px">Eating</div><div class="chips" id="sgoal"></div>
    <div class="feat" style="border:0;padding-bottom:0"><div><b>On vacation</b><p>Missed sessions won’t be flagged as inconsistency.</p></div><button class="sw" role="switch" data-sf="vac" aria-label="On vacation"></button></div>
    <div class="feat"><div><b>Fasting</b><p>For example religious or intermittent fasting. Explains dips from training low on fuel or fluids.</p></div><button class="sw" role="switch" data-sf="fast" aria-label="Fasting"></button></div>
    <div style="display:flex;gap:8px;align-items:center;margin-top:8px"><label for="sdate" class="mute" style="flex:none">Changes apply from</label><input type="date" id="sdate" style="flex:1"></div>
    <div id="shist" class="mute" style="font-size:13px;margin-top:8px"></div></div>
  <div class="card"><h2>Features</h2><p class="mute" style="margin-top:0">Turning a feature off only hides it. Nothing you’ve logged is changed or deleted, and turning it back on brings everything back.</p><div id="feats"></div></div>
  <div class="card"><h2>Previous column</h2><div class="chips" id="pmode"><button data-p="same">Same routine</button><button data-p="any">Any session</button></div><div class="mute" style="margin-top:8px">What the set table compares against. "Same routine" suits an Upper/Lower split. It falls back to any session if that routine never included the exercise.</div></div>
  <div class="card"><h2>Units</h2><div class="chips" id="units"><button data-u="lb">lb</button><button data-u="kg">kg</button></div><div class="mute" style="margin-top:8px">Labels only. Numbers you've already logged aren't converted.</div></div>
  <div class="card"><h2>Backup</h2><p class="mute" style="margin-top:0" id="syncNote">Saved on this device.</p>
    <div class="chips"><button id="exp">Download backup</button><button id="cpy">Copy backup</button></div>
    <label class="mute" for="imp" style="display:block;margin-top:12px">Restore: paste a backup here</label><textarea id="imp" rows="3" style="width:100%;font-size:16px;border-radius:10px;border:1px solid var(--line);background:var(--card);padding:10px"></textarea>
    <button id="impBtn" style="margin-top:8px">Restore backup</button></div>
  <div class="card"><h2>Try it out</h2><p class="mute" style="margin-top:0">Replace your log with 10 weeks with made-up workouts so you can see the charts, then clear them.</p>
    <div class="chips"><button id="demo">Load sample data</button><button id="wipe">Clear all data</button></div>
</div>
  <div class="card mute">Exercise library: free-exercise-db (Unlicense), stretches removed. Estimated 1RM uses Epley: weight × (1 + reps/30). It's less reliable above about 12 reps.</div>
</section>`;

/** Rest timer bar. */
export const restBarMarkup = html`<div id="restbar" hidden><div id="restP"></div><div class="rb"><div style="flex:1;min-width:0"><div id="restT" class="big">1:30</div><div id="restL" class="mute"></div></div><button data-d="-15" aria-label="15 seconds less">−15</button><button data-d="15" aria-label="15 seconds more">+15</button><button id="restSkip">Skip</button></div></div>`;

/** Bottom sheet. */
export const sheetMarkup = html`<div id="sheet" hidden role="dialog" aria-modal="true"><div id="sheetIn"></div><button id="sheetX" aria-label="Close">Close</button></div>`;

/** Tab bar. */
export const tabBarMarkup = html`<nav class="tabs" id="tabs"><button data-t="log" class="on">Log</button><button data-t="prog">Progress</button><button data-t="body">Body</button><button data-t="rank">Rank</button><button data-t="more">Settings</button></nav>`;

/** Toast. */
export const toastMarkup = html`<div class="toast" id="toast"></div>`;

/** Confirm dialog. */
export const confirmMarkup = html`<div id="confirm" style="position:fixed;inset:0;background:#0008;z-index:20;display:none;place-items:center;padding:20px"><div class="card" style="max-width:360px;width:100%"><div id="cmsg" style="font-weight:600"></div><div class="chips" style="margin-top:12px"><button class="pri" id="cyes">Yes</button><button id="cno">Cancel</button></div></div></div>`;
