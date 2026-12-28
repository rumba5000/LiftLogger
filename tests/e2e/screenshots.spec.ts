import type { Page } from '@playwright/test';
import { test, expect, load, tab, lastDay } from './helpers';
import { steady } from '../fixtures/generate';

/** #app is a fixed-height scroll container, so capture the tab as successive viewport pages. */
async function pages(page: Page, name: string) {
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
});
