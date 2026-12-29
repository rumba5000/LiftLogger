import type { Page } from '@playwright/test';
import { test, expect, load, tab, lastDay } from './helpers';
import { steady } from '../fixtures/generate';

/** #app is a fixed-height scroll container, so capture the tab as successive viewport pages. */
async function pages(page: Page, name: string) {
  // The export/import card is the one new feature (not in legacy); it is screenshotted on its own below.
  await page.evaluate(() => document.getElementById('xcard')?.style.setProperty('display', 'none'));
  const { sh, ch } = await page.locator('#app').evaluate(e => ({ sh: e.scrollHeight, ch: e.clientHeight }));
  const n = Math.max(1, Math.ceil(sh / ch));
  for (let i = 0; i < n; i++) {
    await page.locator('#app').evaluate((e, y) => (e.scrollTop = y), Math.min(i * ch, sh - ch));
    await expect(page).toHaveScreenshot(`${name}-${i}.png`);
  }
}

test.describe('baseline screenshots (390×844)', () => {
  test('log: today, idle', async ({ page }) => {
    await load(page, { state: 'steady' });
    await pages(page, 'log-idle');
  });
  test('log: routine open', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await pages(page, 'log-routine');
  });
  test('log: past day', async ({ page }) => {
    const st = steady();
    await load(page, { state: st });
    await page.locator('#day').fill(lastDay(st));
    await page.locator('#day').dispatchEvent('change');
    await pages(page, 'log-past');
  });
  test('log: empty', async ({ page }) => {
    await load(page, { state: 'empty' });
    await pages(page, 'log-empty');
  });
  test('progress', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'prog');
    await pages(page, 'progress');
  });
  test('body', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'body');
    await pages(page, 'body');
  });
  test('rank', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'rank');
    await pages(page, 'rank');
  });
  test('settings', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'more');
    await pages(page, 'settings');
  });
  test('finish sheet', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-ck="0:0"]').click();
    await page.locator('#finishBtn').click();
    await expect(page.locator('#toast')).not.toHaveClass(/show/, { timeout: 5000 });
    await expect(page).toHaveScreenshot('finish-sheet.png');
  });

  for (const t of ['log', 'prog', 'body', 'rank', 'more'] as const)
    test(`mixed fixture (kg, female): ${t}`, async ({ page }) => {
      await load(page, { state: 'mixed' });
      if (t !== 'log') await tab(page, t);
      else await page.locator('#rchips [data-r="1"]').click();
      if (t === 'prog' && (await page.locator('#insMore').count())) await page.locator('#insMore').click();
      await pages(page, `mixed-${t}`);
    });
  test('routine editor', async ({ page }) => {
    await load(page, { state: { ...steady(), feat: { rest: true } } });
    await page.locator('#redit').click();
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('[data-link="0"]').click();
    await pages(page, 'editor');
  });
  test('exercise page and plate sheet', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('#rbody .exl[data-exname="Butterfly"]').click();
    await expect(page).toHaveScreenshot('expage.png');
    await page.locator('#sheetX').click();
    await page.locator('#platesBtn').click();
    await page.locator('#pt').fill('227');
    await expect(page).toHaveScreenshot('plates.png');
  });
  test('progress with every insight shown, 1Y range, point picked, all sessions', async ({ page }) => {
    await load(page, { state: 'fatigue' });
    await tab(page, 'prog');
    await page.locator('#insMore').click();
    await page.locator('#rng [data-d="365"]').click();
    await page.locator('#c1 [data-pi="2"]').dispatchEvent('click');
    if (await page.locator('#e1all').count()) await page.locator('#e1all').click();
    await pages(page, 'fatigue-prog');
  });
  test('features off: rir, types, notes, rank', async ({ page }) => {
    await load(page, { state: { ...steady(), feat: { rir: false, types: false, notes: false, rank: false } } });
    await page.locator('#rchips [data-r="0"]').click();
    await pages(page, 'feats-off-log');
    await tab(page, 'prog');
    await pages(page, 'feats-off-prog');
  });
  test('add-set form picked with RIR and types', async ({ page }) => {
    await load(page, { state: 'steady' });
    await page.locator('#q').fill('curl');
    await expect(page).toHaveScreenshot('search-curl.png');
    await page.locator('#results button').first().click();
    await page.locator('#app').evaluate(e => (e.scrollTop = 600));
    await expect(page).toHaveScreenshot('picked.png');
  });
  test('export and import card (new feature; dist only)', async ({ page }) => {
    test.skip(process.env.APP !== 'dist', 'not part of legacy');
    await load(page, { state: 'steady' });
    await tab(page, 'more');
    await page.locator('#xcard').scrollIntoViewIfNeeded();
    await expect(page.locator('#xcard')).toHaveScreenshot('xcard.png');
  });
});
