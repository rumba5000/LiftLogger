import { test, expect, load, state, lsGet, text, toast, confirmYes, lastDay } from './helpers';
import { TODAY, NOW_ISO, steady, addDays } from '../fixtures/generate';

const NOW = new Date(NOW_ISO).getTime();

test.describe('routine set table', () => {
  test('renders Upper with previous column and prefilled rows', async ({ page }) => {
    await load(page, { state: 'steady' });
    expect(await text(page, '#rcard')).toMatchSnapshot('rcard-idle.txt');
    await page.locator('#rchips [data-r="0"]').click();
    expect(await text(page, '#rcard')).toMatchSnapshot('rcard-upper.txt');
    const vals = await page
      .locator('#rbody .sr:not(.done)')
      .evaluateAll(rows => rows.map(r => [...r.querySelectorAll('input,select')].map(i => (i as HTMLInputElement).value).join('|')));
    expect(vals.join('\n') + '\n').toMatchSnapshot('upper-pending-values.txt');
  });

  test('check logs a set with RIR, starts a session, stores legacy shape', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-pw="0:0"]').fill('175');
    await page.locator('[data-pr="0:0"]').fill('11');
    await page.locator('[data-pq="0:0"]').selectOption('2');
    await page.locator('[data-ck="0:0"]').click();
    expect(await toast(page)).toMatch(/^(Set logged|New PR! Est\. 1RM [\d,.]+)$/);
    const st = await state(page);
    const s = st.days[TODAY].sets;
    expect(s).toHaveLength(1);
    expect(Object.keys(s[0]).sort()).toEqual(['ex', 'id', 'r', 'rir', 't', 'w']);
    expect(s[0]).toMatchObject({ ex: 'Butterfly', w: 175, r: 11, rir: 2, t: NOW });
    expect(st.days[TODAY].rt).toBe('Upper');
    expect(await lsGet(page, 'liftlog.sess')).toEqual({ day: TODAY, rt: 'Upper', start: NOW });
    await expect(page.locator('#rbody .ri').first().locator('.sr.done')).toHaveCount(1);
    expect(await text(page, '#rbody .ri >> nth=0')).toMatchSnapshot('upper-first-after-check.txt');
  });

  test('RIR 5+ stores 5 and displays 5+', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-pq="0:0"]').selectOption('5');
    await page.locator('[data-ck="0:0"]').click();
    expect((await state(page)).days[TODAY].sets[0].rir).toBe(5);
    await expect(page.locator('#rbody .sr.done .v.q').first()).toHaveText('5+');
  });

  test('empty RIR stores rir:null; invalid reps are rejected', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-pr="0:0"]').fill('');
    await page.locator('[data-ck="0:0"]').click();
    expect(await toast(page)).toBe('Enter weight and reps');
    expect((await state(page)).days[TODAY]).toBeUndefined();
    await page.locator('[data-pr="0:0"]').fill('8');
    await page.locator('[data-ck="0:0"]').click();
    const s = (await state(page)).days[TODAY].sets[0];
    expect(s).toHaveProperty('rir', null);
  });

  test('undo: tapping a checked set removes it; Undo restores it exactly', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-ck="0:0"]').click();
    await page.clock.setFixedTime(NOW + 95_000);
    await page.locator('[data-ck="0:0"]').click();
    const before = (await state(page)).days[TODAY].sets;
    expect(before).toHaveLength(2);
    await page.locator(`[data-un="${before[0].id}"]`).click();
    expect(await toast(page)).toBe('Set removed');
    expect((await state(page)).days[TODAY].sets.map(s => s.id)).toEqual([before[1].id]);
    await page.locator('#undoB').click();
    expect((await state(page)).days[TODAY].sets).toEqual(before);
  });

  test('set types: pending row cycles Working→W→D→F→Working; checked rows store wu/st', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    const sn = page.locator('[data-pt="0:0"]');
    await expect(sn).toHaveText('1');
    await sn.click();
    await expect(page.locator('[data-pt="0:0"]')).toHaveText('W');
    await expect(page.locator('[data-pt="0:0"]')).toHaveAttribute('aria-label', 'Set type: Warmup. Tap to change');
    await page.locator('[data-pt="0:0"]').click();
    await expect(page.locator('[data-pt="0:0"]')).toHaveText('D');
    await page.locator('[data-pt="0:0"]').click();
    await expect(page.locator('[data-pt="0:0"]')).toHaveText('F');
    await page.locator('[data-pt="0:0"]').click();
    await expect(page.locator('[data-pt="0:0"]')).toHaveText('1');

    // warmup
    await page.locator('[data-pt="0:0"]').click();
    expect(await text(page, '#rbody .ri >> nth=0')).toMatchSnapshot('warmup-pending-row.txt');
    // no warmup last time -> blank weight and reps
    await expect(page.locator('[data-pw="0:0"]')).toHaveValue('');
    await expect(page.locator('[data-pr="0:0"]')).toHaveValue('');
    await page.locator('[data-pw="0:0"]').fill('90');
    await page.locator('[data-pr="0:0"]').fill('10');
    await page.locator('[data-ck="0:0"]').click();
    expect(await toast(page)).toBe('Warmup logged');
    let sets = (await state(page)).days[TODAY].sets;
    expect(sets[0].wu).toBe(true);
    expect(sets[0]).not.toHaveProperty('st');
    // drop
    await page.locator('[data-pt="0:0"]').click();
    await page.locator('[data-pt="0:0"]').click();
    await page.locator('[data-ck="0:0"]').click();
    sets = (await state(page)).days[TODAY].sets;
    expect(sets[1].st).toBe('d');
    expect(sets[1]).not.toHaveProperty('wu');
    // tapping a done row's type cycles the stored type: d -> f -> n -> w
    await page.locator(`[data-ty="${sets[1].id}"]`).click();
    expect((await state(page)).days[TODAY].sets[1].st).toBe('f');
    await page.locator(`[data-ty="${sets[1].id}"]`).click();
    const n = (await state(page)).days[TODAY].sets[1];
    expect(n).not.toHaveProperty('st');
    expect(n).not.toHaveProperty('wu');
    await page.locator(`[data-ty="${sets[1].id}"]`).click();
    expect((await state(page)).days[TODAY].sets[1].wu).toBe(true);
    expect(await text(page, '#rbody .ri >> nth=0')).toMatchSnapshot('types-after-cycle.txt');
  });

  test('+ Set and − Set change pending rows', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    const ri = page.locator('#rbody .ri').first();
    await expect(ri.locator('.sr')).toHaveCount(2);
    await ri.locator('[data-xs="0"]').click();
    await expect(page.locator('#rbody .ri').first().locator('.sr')).toHaveCount(3);
    await page.locator('#rbody .ri').first().locator('[data-xr="0"]').click();
    await expect(page.locator('#rbody .ri').first().locator('.sr')).toHaveCount(2);
    await expect(page.locator('#rbody .ri').first().locator('[data-xr]')).toHaveCount(0);
  });

  test('routine editor: reorder, sets, rest, superset, note, rename, swap, add, delete', async ({ page }) => {
    await load(page, { state: { ...steady(), feat: { rest: true } } });
    await page.locator('#redit').click();
    await page.locator('#rchips [data-r="0"]').click();
    expect(await text(page, '#rcard')).toMatchSnapshot('editor.txt');
    await page.locator('[data-up="1"]').click();
    await page.locator('[data-ns="0"]').click();
    await page.locator('[data-rest="0"]').click();
    await page.locator('[data-link="0"]').click();
    await page.locator('[data-note="1"]').fill('Seat 4');
    await page.locator('[data-note="1"]').blur();
    await page.locator('[data-rm="9"]').click();
    await page.locator('#rname').fill('Push');
    await page.locator('#rname').blur();
    await page.locator('[data-swap="2"]').click();
    await expect(page.locator('#pm')).toBeVisible();
    await expect(page.locator('#pmt')).toHaveText('Pick a replacement for Wide-Grip Lat Pulldown');
    await page.locator('#q').fill('pullups');
    await page.locator('#results [data-n="Pullups"]').click();
    expect(await toast(page)).toBe('Swapped');
    await page.locator('#radd').click();
    await page.locator('#q').fill('face pull');
    await page.locator('#results button').first().click();
    expect(await toast(page)).toBe('Added to routine');
    const st = await state(page);
    expect(JSON.stringify(st.routines, null, 1)).toMatchSnapshot('routines-after-edit.json');
    // rename retags logged days
    expect(Object.values(st.days).filter(d => d.rt === 'Upper')).toHaveLength(0);
    expect(Object.values(st.days).filter(d => d.rt === 'Push').length).toBeGreaterThan(0);
    await page.locator('[data-del-r]').click();
    await expect(page.locator('#cmsg')).toHaveText('Delete the Push routine? Logged sets stay.');
    await confirmYes(page);
    expect(((await state(page)).routines as { name: string }[]).map(r => r.name)).toEqual(['Lower']);
  });
});

test.describe('single-set add', () => {
  test('search, pick, warmup type, RIR, PR toast, stored shape', async ({ page }) => {
    await load(page, { state: 'steady' });
    expect(await text(page, '#results')).toMatchSnapshot('results-recent.txt');
    await page.locator('#q').fill('bench');
    expect(await text(page, '#results')).toMatchSnapshot('results-bench.txt');
    await page.locator('#eqf [data-e="dumbbell"]').click();
    expect(await text(page, '#results')).toMatchSnapshot('results-bench-dumbbell.txt');
    await page.locator('#eqf [data-e="all"]').click();
    await page.locator('#results [data-n="Barbell Bench Press - Medium Grip"]').click();
    expect(await text(page, '#picked')).toMatchSnapshot('picked-bench.txt');
    await expect(page.locator('#w')).not.toHaveValue('');
    await page.locator('#stypes [data-t="w"]').click();
    await page.locator('#rq').selectOption('3');
    await page.locator('#add').click();
    expect(await toast(page)).toBe('Warmup added');
    await expect(page.locator('#stypes .on')).toHaveAttribute('data-t', 'n');
    await page.locator('#w').fill('400');
    await page.locator('#r').fill('5');
    await page.locator('#rq').selectOption('');
    await page.locator('#r').press('Enter');
    expect(await toast(page)).toMatch(/^New PR! Est\. 1RM 466\.7$/);
    const sets = (await state(page)).days[TODAY].sets;
    expect(sets[0]).toMatchObject({ ex: 'Barbell Bench Press - Medium Grip', rir: 3, wu: true, t: NOW });
    expect(Object.keys(sets[1]).sort()).toEqual(['ex', 'id', 'r', 'rir', 't', 'w']);
    expect(sets[1]).toMatchObject({ w: 400, r: 5, rir: null });
    expect(await text(page, '#daylog')).toMatchSnapshot('daylog-after-add.txt');
  });

  test('drop and failure types from the add form', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#q').fill('hammer curls');
    await page.locator('#results [data-n="Hammer Curls"]').click();
    await page.locator('#stypes [data-t="d"]').click();
    await page.locator('#add').click();
    await page.locator('#stypes [data-t="f"]').click();
    await page.locator('#add').click();
    const sets = (await state(page)).days[TODAY].sets;
    expect(sets.map(s => s.st)).toEqual(['d', 'f']);
    expect(await text(page, '#daylog')).toMatchSnapshot('daylog-drop-failure.txt');
  });

  test('validation and custom exercise', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#q').fill('Zercher Walk');
    expect(await text(page, '#results')).toMatchSnapshot('results-custom.txt');
    await page.locator('#results [data-c="1"]').click();
    await expect(page.locator('#pmus')).toHaveText('Custom exercise');
    await expect(page.locator('#last')).toHaveText('First time logging this one.');
    await page.locator('#add').click();
    expect(await toast(page)).toBe('Enter weight and reps');
    await page.locator('#w').fill('95');
    await page.locator('#r').fill('6');
    await page.locator('#add').click();
    expect(await toast(page)).toBe('Set added');
    await page.locator('#unpick').click();
    await expect(page.locator('#q')).toBeVisible();
    expect(await text(page, '#results')).toMatchSnapshot('results-recent-after-custom.txt');
  });

  test('inline edit and delete of a logged set', async ({ page }) => {
    const st = steady();
    const d = lastDay(st);
    await load(page, { state: st });
    await page.locator('#day').fill(d);
    await page.locator('#day').dispatchEvent('change');
    expect(await text(page, '#pastbar')).toMatchSnapshot('pastbar.txt');
    const first = st.days[d].sets[1];
    await page.locator(`[data-ed="${first.id}"]`).click();
    await page.locator('#ew').fill('999');
    await page.locator('#er').fill('3');
    await page.locator('#eq').selectOption('1');
    await page.locator('#et').selectOption('f');
    await page.locator(`[data-save="${first.id}"]`).click();
    expect(await toast(page)).toBe('Set updated');
    let s = (await state(page)).days[d].sets[1];
    expect(s).toEqual({ ...first, w: 999, r: 3, rir: 1, st: 'f' });
    await page.locator(`#daylog [data-del="${first.id}"]`).click();
    await expect(page.locator('#cmsg')).toHaveText('Delete this set?');
    await confirmYes(page);
    s = (await state(page)).days[d].sets.find(x => x.id === first.id)!;
    expect(s).toBeUndefined();
  });

  test('day navigation and day-type select', async ({ page }) => {
    const st = steady();
    await load(page, { state: st });
    expect(await text(page, '#daylog')).toMatchSnapshot('daylog-today-empty.txt');
    await page.locator('#dprev').click();
    await page.locator('#dprev').click();
    await expect(page.locator('#day')).toHaveValue(addDays(TODAY, -2));
    expect(await text(page, '#daylog')).toMatchSnapshot('daylog-monday.txt');
    const d = lastDay(st);
    await page.locator('#day').fill(d);
    await page.locator('#day').dispatchEvent('change');
    await page.locator('#drt').selectOption('Lower');
    expect(await toast(page)).toBe('Marked as Lower day');
    expect((await state(page)).days[d].rt).toBe('Lower');
    await page.locator('#drt').selectOption('');
    expect(await toast(page)).toBe('Routine tag removed');
    expect((await state(page)).days[d].rt).toBe('');
    await page.locator('#day').fill(addDays(TODAY, -2));
    await page.locator('#day').dispatchEvent('change');
    await page.locator('#dnext').click();
    await page.locator('#dnext').click();
    await page.locator('#dnext').click();
    expect(await text(page, '#pastbar')).toMatchSnapshot('pastbar-future.txt');
    await page.locator('#pastx').click();
    await expect(page.locator('#pastbar')).toBeHidden();
  });
});

test.describe('copy, paste, clear day', () => {
  test('copy stores liftlog.clip; paste into empty day; paste into non-empty asks', async ({ page }) => {
    const st = steady();
    const src = lastDay(st);
    await load(page, { state: st });
    await page.locator('#day').fill(src);
    await page.locator('#day').dispatchEvent('change');
    await page.locator('[data-copy]').click();
    expect(await toast(page)).toBe(`Copied ${st.days[src].sets.length} sets. Open another day to paste`);
    const clip = await lsGet(page, 'liftlog.clip');
    expect(JSON.stringify(clip, null, 1)).toMatchSnapshot('clip.json');
    await expect(page.locator('[data-paste]')).toHaveCount(0); // not offered on the source day
    await page.locator('#todayBtn').click();
    expect(await text(page, '#daylog')).toMatchSnapshot('daylog-paste-offer.txt');
    await page.locator('[data-paste]').click();
    expect(await toast(page)).toBe(`Pasted ${clip.sets.length} sets`);
    const pasted = (await state(page)).days[TODAY];
    expect(pasted.rt).toBe(clip.rt);
    expect(pasted.sets.map(s => s.t)).toEqual(clip.sets.map((_: unknown, i: number) => NOW + i));
    expect(pasted.sets.map(({ id: _i, t: _t, ...s }) => s)).toEqual(clip.sets);
    await page.locator('[data-paste]').click();
    await expect(page.locator('#cmsg')).toHaveText(
      new RegExp(`^Add ${clip.sets.length} sets from .+ to Wed, Mar 18\\? Its ${clip.sets.length} existing sets stay\\.$`),
    );
    await confirmYes(page);
    expect((await state(page)).days[TODAY].sets).toHaveLength(clip.sets.length * 2);
  });

  test('clear day asks twice and deletes the day', async ({ page }) => {
    const st = steady();
    const d = lastDay(st);
    await load(page, { state: st });
    await page.locator('#day').fill(d);
    await page.locator('#day').dispatchEvent('change');
    await page.locator('[data-clear]').click();
    expect(await page.locator('#cmsg').innerText()).toMatchSnapshot('clear-ask-1.txt');
    await confirmYes(page);
    expect(await page.locator('#cmsg').innerText()).toMatchSnapshot('clear-ask-2.txt');
    await expect(page.locator('#cyes')).toHaveText(`Delete ${st.days[d].sets.length} sets`);
    await confirmYes(page);
    expect((await state(page)).days[d]).toBeUndefined();
  });

  test('clipboard from a previous session is offered after reload', async ({ page }) => {
    const clip = {
      from: '2026-03-01',
      rt: 'Lower',
      sets: [
        { ex: 'Leg Press', w: 300, r: 10, rir: 2 },
        { ex: 'Leg Press', w: 150, r: 10, rir: null, wu: true },
      ],
    };
    await load(page, { state: 'empty', extra: { 'liftlog.clip': clip } });
    await expect(page.locator('[data-paste]')).toHaveText('Paste Sun, Mar 1 (2 sets)');
    await page.locator('[data-paste]').click();
    const sets = (await state(page)).days[TODAY].sets;
    expect(sets[1].wu).toBe(true);
    expect((await state(page)).days[TODAY].rt).toBe('Lower');
  });
});

test.describe('month grid', () => {
  test('levels, streaks and navigation', async ({ page }) => {
    await load(page, { state: 'steady' });
    const cells = () =>
      page
        .locator('#grid [data-d]')
        .evaluateAll(
          es =>
            es
              .map(e => `${e.getAttribute('data-d')} ${e.className.trim().replace(/\s+/g, ' ')} ${(e as HTMLElement).innerText.replace(/\n/g, '/')}`)
              .join('\n') + '\n',
        );
    expect(await cells()).toMatchSnapshot('grid-march.txt');
    expect(await text(page, '.streak')).toMatchSnapshot('streak.txt');
    await page.locator('#mprev').click();
    await expect(page.locator('#mlabel')).toHaveText('February 2026');
    expect(await cells()).toMatchSnapshot('grid-feb.txt');
    await page.locator('#grid [data-d="2026-02-16"]').click();
    await expect(page.locator('#day')).toHaveValue('2026-02-16');
    await page.locator('#mtoday').click();
    await expect(page.locator('#mlabel')).toHaveText('March 2026');
    await expect(page.locator('#day')).toHaveValue(TODAY);
  });
});
