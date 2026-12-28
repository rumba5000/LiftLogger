import { test, expect, load, state, lsGet, text, toast, svg } from './helpers';
import { TODAY, NOW_ISO, steady } from '../fixtures/generate';

const NOW = new Date(NOW_ISO).getTime();
const MIN = 60_000;

test.describe('workout session', () => {
  test('start, log, finish summary with PRs and weekly sets, note and duration saved', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('#startBtn').click();
    expect(await lsGet(page, 'liftlog.sess')).toEqual({ day: TODAY, rt: 'Upper', start: NOW });
    expect(await text(page, '#sessbar')).toMatchSnapshot('sessbar-start.txt');
    await page.clock.setFixedTime(NOW + 4 * MIN);
    await page.locator('[data-pw="0:0"]').fill('230');
    await page.locator('[data-ck="0:0"]').click();
    await page.clock.setFixedTime(NOW + 8 * MIN);
    await page.locator('[data-ck="0:0"]').click();
    await page.clock.setFixedTime(NOW + 75 * MIN);
    await page.locator('[data-ck="1:0"]').click();
    expect(await text(page, '#sessbar')).toMatchSnapshot('sessbar-running.txt');
    await page.locator('#finishBtn').click();
    await expect(page.locator('#sheet')).toBeVisible();
    expect(await text(page, '#sheetIn')).toMatchSnapshot('finish-summary.txt');
    expect((await state(page)).days[TODAY].dur).toBe(75);
    expect(await lsGet(page, 'liftlog.sess')).toBeNull();
    await page.locator('#snote').fill('  Good pump  ');
    await page.locator('#sdone').click();
    await expect(page.locator('#sheet')).toBeHidden();
    const day = (await state(page)).days[TODAY];
    expect(day.note).toBe('Good pump');
    expect(Object.keys(day)).toEqual(['sets', 'rt', 'dur', 'note']);
    expect(await text(page, '#daylog')).toMatchSnapshot('daylog-after-finish.txt');
  });

  test('finishing under 5 minutes does not store a duration; empty note removes it', async ({ page }) => {
    const st = steady();
    await load(page, { state: st });
    await page.locator('#rchips [data-r="1"]').click();
    await page.locator('[data-ck="0:0"]').click();
    await page.clock.setFixedTime(NOW + 3 * MIN);
    await page.locator('#finishBtn').click();
    expect(await text(page, '#sheetIn')).toMatchSnapshot('finish-short.txt');
    await page.locator('#sdone').click();
    const day = (await state(page)).days[TODAY];
    expect(day).not.toHaveProperty('dur');
    expect(day).not.toHaveProperty('note');
  });

  test('stale session older than 8h is discarded; current one is restored', async ({ page }) => {
    await load(page, { state: 'steady', extra: { 'liftlog.sess': { day: TODAY, rt: 'Lower', start: NOW - 9 * 3600e3 } } });
    expect(await lsGet(page, 'liftlog.sess')).toBeNull();
    await page.context().clearCookies();
  });

  test('session restored from storage shows the live bar', async ({ page }) => {
    await load(page, { state: 'steady', extra: { 'liftlog.sess': { day: TODAY, rt: 'Lower', start: NOW - 65 * MIN } } });
    await page.locator('#rchips [data-r="1"]').click();
    expect(await text(page, '#sessbar')).toMatchSnapshot('sessbar-restored.txt');
  });
});

test.describe('rest timer', () => {
  test('off by default: checking a set shows no rest bar', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-ck="0:0"]').click();
    await expect(page.locator('#restbar')).toBeHidden();
    expect(await lsGet(page, 'liftlog.rest')).toBeNull();
  });

  test('when on: starts after a check, ±15, skip, warmup capped at 60s, persisted', async ({ page }) => {
    await load(page, { state: { ...steady(), feat: { rest: true } } });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-ck="0:0"]').click();
    await expect(page.locator('#restbar')).toBeVisible();
    await expect(page.locator('#restT')).toHaveText('1:30');
    await expect(page.locator('#restL')).toHaveText('Rest after Butterfly');
    expect(await lsGet(page, 'liftlog.rest')).toEqual({ end: NOW + 90_000, total: 90, label: 'Rest after Butterfly' });
    await page.locator('#restbar [data-d="15"]').click();
    await expect(page.locator('#restT')).toHaveText('1:45');
    await page.locator('#restbar [data-d="-15"]').click();
    await page.locator('#restbar [data-d="-15"]').click();
    await expect(page.locator('#restT')).toHaveText('1:15');
    expect(await lsGet(page, 'liftlog.rest')).toEqual({ end: NOW + 75_000, total: 75, label: 'Rest after Butterfly' });
    await page.clock.setFixedTime(NOW + 80_000);
    await expect(page.locator('#restT')).toHaveText('Rest over');
    await expect(page.locator('#restL')).toHaveText('Next set');
    await expect(page.locator('#restbar')).toHaveClass(/over/);
    await page.locator('#restSkip').click();
    await expect(page.locator('#restbar')).toBeHidden();
    expect(await lsGet(page, 'liftlog.rest')).toBeNull();
    await page.locator('[data-pt="0:0"]').click();
    await page.locator('[data-pw="0:0"]').fill('90');
    await page.locator('[data-pr="0:0"]').fill('10');
    await page.locator('[data-ck="0:0"]').click();
    await expect(page.locator('#restT')).toHaveText('1:00');
  });

  test('superset: no rest between linked exercises', async ({ page }) => {
    const st = steady();
    st.feat = { rest: true };
    st.routines = [
      {
        name: 'SS',
        items: [
          { ex: 'Butterfly', sets: 2, w: 150, r: 10, note: '', ss: true },
          { ex: 'T-Bar Row with Handle', sets: 2, w: 90, r: 8, note: '' },
        ],
      },
    ];
    await load(page, { state: st });
    await page.locator('#rchips [data-r="0"]').click();
    expect(await text(page, '#rbody')).toMatchSnapshot('superset-body.txt');
    await page.locator('[data-ck="0:0"]').click();
    expect(await toast(page)).toBe('Logged: next exercise in the superset');
    await expect(page.locator('#restbar')).toBeHidden();
    await page.locator('[data-ck="1:0"]').click();
    await expect(page.locator('#restbar')).toBeVisible();
  });

  test('a running timer is restored from storage', async ({ page }) => {
    await load(page, {
      state: { ...steady(), feat: { rest: true } },
      extra: { 'liftlog.rest': { end: NOW + 42_000, total: 90, label: 'Rest after Leg Press' } },
    });
    await expect(page.locator('#restT')).toHaveText('0:42');
  });
});

test.describe('plates and exercise pages', () => {
  test('plate calculator', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('#platesBtn').click();
    await page.locator('#pt').fill('227');
    expect(await text(page, '#pres')).toMatchSnapshot('plates-227.txt');
    await page.locator('#pb').selectOption('0');
    await page.locator('#pt').fill('230');
    expect(await text(page, '#pres')).toMatchSnapshot('plates-230-loaded.txt');
    expect((await state(page)).pbar).toBe(0);
    await page.locator('#pt').fill('20');
    await page.locator('#pb').selectOption('45');
    await expect(page.locator('#pres')).toHaveText('Enter a target above the bar weight.');
    await page.locator('#sheetX').click();
    await expect(page.locator('#sheet')).toBeHidden();
  });

  test('exercise page: records, chart, history; tapping a day opens it', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('#rbody .exl[data-exname="Butterfly"]').click();
    // the chart is drawn on the next animation frame
    await expect(page.locator('#exc line').first()).toBeAttached();
    expect(await text(page, '#sheetIn')).toMatchSnapshot('expage-butterfly.txt');
    expect(await svg(page, '#exc')).toMatchSnapshot('expage-chart.svg.txt');
    const first = page.locator('#sheetIn .hrow').first();
    const d = await first.getAttribute('data-day');
    await first.click();
    await expect(page.locator('#sheet')).toBeHidden();
    await expect(page.locator('#day')).toHaveValue(d!);
  });
});
