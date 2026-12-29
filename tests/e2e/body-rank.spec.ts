import { test, expect, load, state, tab, text, toast, svg } from './helpers';
import { steady, TODAY } from '../fixtures/generate';

/** muscle -> fill for every path on a body map (front+back, both mirrored halves). */
const fills = (page: import('@playwright/test').Page, ids: string[]) =>
  page.evaluate(ids => {
    const out: string[] = [];
    for (const id of ids) {
      const seen = new Map<string, string>();
      for (const p of document.querySelectorAll(`#${id} .mus`)) seen.set(p.getAttribute('data-m')!, p.getAttribute('fill')!);
      for (const [m, f] of [...seen].sort()) out.push(`${id} ${m} ${f}`);
    }
    return out.join('\n') + '\n';
  }, ids);

test.describe('muscle heatmap', () => {
  test('windows 72h / 7 / 14 / 30 days: colours and sets per week', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'body');
    for (const d of ['3', '7', '14', '30']) {
      await page.locator(`#hw [data-d="${d}"]`).click();
      expect(await fills(page, ['front', 'back'])).toMatchSnapshot(`heat-${d}.txt`);
      expect(await text(page, '#mlist')).toMatchSnapshot(`mlist-${d}.txt`);
      expect(await text(page, '#htip')).toMatchSnapshot(`htip-${d}.txt`);
    }
    expect(await svg(page, '#front')).toMatchSnapshot('front.svg.txt');
    expect(await svg(page, '#back')).toMatchSnapshot('back.svg.txt');
  });

  test('tapping a muscle explains its numbers', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'body');
    for (const m of ['chest', 'quads', 'side delts']) {
      await page.locator(`#front [data-m="${m}"]`).first().dispatchEvent('click');
      expect(await text(page, '#htip')).toMatchSnapshot(`tip-${m.replace(' ', '-')}.txt`);
    }
    await page.locator('#back [data-m="lats"]').first().dispatchEvent('click');
    expect(await text(page, '#htip')).toMatchSnapshot('tip-lats.txt');
  });
});

test.describe('rank and FFMI', () => {
  test('rank hero, ladder, focus/expiring, lifts list, rank map', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'rank');
    expect(await text(page, '#rkhero')).toMatchSnapshot('rkhero.txt');
    expect(String(await page.locator('#rkhero .ladder i.got').count())).toMatchSnapshot('ladder-got.txt');
    expect(await text(page, '#rklist')).toMatchSnapshot('rklist-180.txt');
    expect(await fills(page, ['rfront', 'rback'])).toMatchSnapshot('rankmap.txt');
    await page.locator('#rfront [data-m="chest"]').first().dispatchEvent('click');
    expect(await text(page, '#rtip')).toMatchSnapshot('rtip-chest.txt');
    await page.locator('#rback [data-m="traps"]').first().dispatchEvent('click');
    await expect(page.locator('#rtip')).toHaveText('Traps: no ranked lift in this window');
  });

  test('window chips, machine and height toggles persist', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'rank');
    await page.locator('#rkw [data-d="90"]').click();
    expect(await text(page, '#rkhero')).toMatchSnapshot('rkhero-90.txt');
    await page.locator('#rkw [data-d="0"]').click();
    expect(await text(page, '#rklist')).toMatchSnapshot('rklist-all.txt');
    await page.locator('#rkm').click();
    await expect(page.locator('#rkm')).toHaveText('Machine and cable lifts: off');
    expect((await state(page)).rkM).toBe(false);
    expect(await text(page, '#rklist')).toMatchSnapshot('rklist-nomachine.txt');
    await page.locator('#rkh').click();
    await expect(page.locator('#rkh')).toHaveText('Height adjustment: off');
    expect((await state(page)).rkH).toBe(false);
    expect(await text(page, '#rkhero')).toMatchSnapshot('rkhero-noheight.txt');
    await page.locator('#rkm').click();
    expect((await state(page)).rkM).toBe(true);
  });

  test('FFMI card', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'rank');
    expect(await text(page, '#ffmi')).toMatchSnapshot('ffmi.txt');
    expect(await svg(page, '#cffmi')).toMatchSnapshot('cffmi.svg.txt');
  });

  test('female, kg units: rank, FFMI and height in cm', async ({ page }) => {
    await load(page, { state: 'mixed' });
    await tab(page, 'rank');
    expect(await text(page, '#rkhero')).toMatchSnapshot('kg-rkhero.txt');
    expect(await text(page, '#rklist')).toMatchSnapshot('kg-rklist.txt');
    expect(await text(page, '#ffmi')).toMatchSnapshot('kg-ffmi.txt');
    await expect(page.locator('#hcm')).toHaveValue('165');
  });

  test('profile: prompts, validation, save adds a dated log entry', async ({ page }) => {
    await load(page, { state: { units: 'lb', days: steady().days } });
    await tab(page, 'rank');
    expect(await text(page, '#rkhero')).toMatchSnapshot('rkhero-noprofile.txt');
    expect(await text(page, '#ffmi')).toMatchSnapshot('ffmi-noprofile.txt');
    await page.locator('#psave').click();
    expect(await toast(page)).toBe('Add sex and bodyweight');
    await page.locator('#psex').selectOption('m');
    await page.locator('#pbw').fill('200');
    await page.locator('#hft').fill('6');
    await page.locator('#hinch').fill('1');
    await page.locator('#pbf').fill('70');
    await page.locator('#psave').click();
    expect(await toast(page)).toBe('Body fat should be between 2 and 60%');
    await page.locator('#pbf').fill('18');
    await page.locator('#psave').click();
    expect(await toast(page)).toBe('Saved');
    expect((await state(page)).profile).toEqual({ sex: 'm', bw: 200, h: (6 * 12 + 1) * 2.54, bf: 18, log: [{ d: TODAY, bw: 200, bf: 18 }] });
    expect(await text(page, '#rkhero')).toMatchSnapshot('rkhero-after-save.txt');
    expect(await text(page, '#ffmi')).toMatchSnapshot('ffmi-after-save.txt');
    // saving again the same day replaces that day's entry
    await page.locator('#pbw').fill('201');
    await page.locator('#psave').click();
    expect((await state(page)).profile!.log).toEqual([{ d: TODAY, bw: 201, bf: 18 }]);
  });
});
