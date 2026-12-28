import { test, expect, load, tab, text, svg } from './helpers';

test.describe('progress tab cards', () => {
  test.beforeEach(async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'prog');
  });

  test('exercise picker, range chips and stats', async ({ page }) => {
    expect((await page.locator('#pex option').allInnerTexts()).join('\n')).toMatchSnapshot('pex-options.txt');
    expect(await text(page, '#pstats')).toMatchSnapshot('stats-default.txt');
    for (const d of ['30', '180', '365', '0']) {
      await page.locator(`#rng [data-d="${d}"]`).click();
      expect(await text(page, '#pstats')).toMatchSnapshot(`stats-rng-${d}.txt`);
    }
    await page.locator('#pex').selectOption('Leg Press');
    expect(await text(page, '#pstats')).toMatchSnapshot('stats-legpress-all.txt');
  });

  test('estimated 1RM chart, details, point pick, session list', async ({ page }) => {
    expect(await svg(page, '#c1')).toMatchSnapshot('c1.svg.txt');
    expect(await text(page, '#e1box')).toMatchSnapshot('e1box.txt');
    await page.locator('#c1 [data-pi="1"]').click();
    expect(await text(page, '#e1box .pick')).toMatchSnapshot('e1-pick-1.txt');
    expect(await svg(page, '#c1')).toMatchSnapshot('c1-pick-1.svg.txt');
    const more = page.locator('#e1all');
    if (await more.count()) {
      await more.click();
      expect(await text(page, '#e1box .slist')).toMatchSnapshot('e1-all.txt');
    }
    const row = page.locator('#e1box .srow').first();
    const d = await row.getAttribute('data-day');
    await row.click();
    await expect(page.locator('#tab-log')).toBeVisible();
    await expect(page.locator('#day')).toHaveValue(d!);
  });

  test('records and training weights', async ({ page }) => {
    expect(await text(page, '#precs')).toMatchSnapshot('records.txt');
  });

  test('volume per session and weekly sets charts', async ({ page }) => {
    expect(await svg(page, '#c2')).toMatchSnapshot('c2.svg.txt');
    expect(await svg(page, '#c3')).toMatchSnapshot('c3.svg.txt');
  });

  test('effort mix', async ({ page }) => {
    expect(await text(page, '#peffort')).toMatchSnapshot('effort.txt');
    expect(await svg(page, '#cef')).toMatchSnapshot('cef.svg.txt');
  });

  test('muscle distribution', async ({ page }) => {
    expect(await text(page, '#pdist')).toMatchSnapshot('dist.txt');
    await page.locator('#rng [data-d="30"]').click();
    expect(await text(page, '#pdist')).toMatchSnapshot('dist-30.txt');
  });

  test('balance over time', async ({ page }) => {
    expect(await text(page, '#pbal')).toMatchSnapshot('balance.txt');
    expect(await svg(page, '#cbal')).toMatchSnapshot('cbal.svg.txt');
  });

  test('workout duration', async ({ page }) => {
    expect(await text(page, '#pdur')).toMatchSnapshot('duration.txt');
    expect(await svg(page, '#cdur')).toMatchSnapshot('cdur.svg.txt');
  });

  test('strength rank over time', async ({ page }) => {
    expect(await text(page, '#pstr')).toMatchSnapshot('strend.txt');
    expect(await svg(page, '#cstr')).toMatchSnapshot('cstr.svg.txt');
  });

  test('monthly and yearly report with navigation', async ({ page }) => {
    expect(await text(page, '#prep')).toMatchSnapshot('report-month.txt');
    await page.locator('#prep [data-rp="1"]').click();
    expect(await text(page, '#prep')).toMatchSnapshot('report-month-prev.txt');
    await page.locator('#prep [data-rp="1"]').click();
    await page.locator('#prep [data-rp="1"]').click();
    expect(await text(page, '#prep')).toMatchSnapshot('report-month-prev3.txt');
    await page.locator('#prep [data-rm="y"]').click();
    expect(await text(page, '#prep')).toMatchSnapshot('report-year.txt');
    await expect(page.locator('#prep [data-rp="-1"]')).toBeDisabled();
  });

  test('top movers; tapping one selects it', async ({ page }) => {
    expect(await text(page, '#movers')).toMatchSnapshot('movers.txt');
    const b = page.locator('#movers [data-mv]').first();
    const n = await b.getAttribute('data-mv');
    await b.click();
    await expect(page.locator('#pex')).toHaveValue(n!);
  });

  test('personal records table', async ({ page }) => {
    expect(await text(page, '#prs')).toMatchSnapshot('prs.txt');
  });
});

test.describe('progress tab special cases', () => {
  test('bodyweight exercise switches to reps', async ({ page }) => {
    await load(page, {
      state: {
        units: 'lb',
        days: {
          '2026-03-02': { sets: [{ id: 'a', ex: 'Pullups', w: 0, r: 8, rir: 2, t: 1 }], rt: '' },
          '2026-03-09': { sets: [{ id: 'b', ex: 'Pullups', w: 0, r: 10, rir: 1, t: 2 }], rt: '' },
          '2026-03-16': { sets: [{ id: 'c', ex: 'Pullups', w: 0, r: 11, t: 3 }], rt: '' },
        },
      },
    });
    await tab(page, 'prog');
    await expect(page.locator('#c1t')).toHaveText('Best reps (bodyweight)');
    expect(await text(page, '#pstats')).toMatchSnapshot('bw-stats.txt');
    expect(await text(page, '#e1box')).toMatchSnapshot('bw-e1box.txt');
    expect(await text(page, '#prs')).toMatchSnapshot('bw-prs.txt');
    await expect(page.locator('#precs')).toBeHidden();
  });

  test('empty log', async ({ page }) => {
    await load(page, { state: 'empty' });
    await tab(page, 'prog');
    expect(await text(page, '#tab-prog')).toMatchSnapshot('empty.txt');
  });
});

test.describe('insights on fixtures', () => {
  for (const name of ['steady', 'fatigue', 'mixed', 'early', 'empty'] as const) {
    test(`insights: ${name}`, async ({ page }) => {
      await load(page, { state: name });
      await tab(page, 'prog');
      expect(await text(page, '#insights')).toMatchSnapshot(`insights-${name}.txt`);
      const more = page.locator('#insMore');
      if (await more.count()) {
        await more.click();
        expect(await text(page, '#insights')).toMatchSnapshot(`insights-${name}-all.txt`);
        await expect(page.locator('#insMore')).toHaveText('Show fewer');
      }
    });
  }
});
