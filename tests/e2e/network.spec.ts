import { test, expect, load, tab } from './helpers';

test('makes no network requests besides loading the page itself', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', r => urls.push(r.url()));
  await load(page, { state: 'steady' });
  for (const t of ['prog', 'body', 'rank', 'more', 'log'] as const) await tab(page, t);
  await page.locator('#rchips [data-r="0"]').click();
  await page.locator('#rbody .exl').first().click();
  expect(urls.map(u => new URL(u).pathname)).toEqual([new URL(page.url()).pathname]);
});
