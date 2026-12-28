import { readFileSync } from 'node:fs';
import { test, expect, load, state, tab, text, toast, confirmYes } from './helpers';
import { steady, TODAY } from '../fixtures/generate';

// The export/import card is new in the React build; legacy has no counterpart.
test.skip(() => process.env.APP !== 'dist', 'export/import exists only in the refactored app');

const other = {
  app: 'liftlog',
  v: 3,
  units: 'kg',
  days: {
    '2025-11-03': { sets: [{ id: 'x1', ex: 'Leg Press', w: 100, r: 10, t: 5 }], rt: 'Lower' },
    [TODAY]: { sets: [{ id: 'x2', ex: 'Butterfly', w: 80, r: 12, t: 6 }], rt: '' },
  },
  routines: [{ name: 'A', items: [] }],
  status: [{ d: '2026-01-01', goal: 'cut', vac: false, fast: false }],
};

test('export downloads the full dataset as JSON', async ({ page }) => {
  const st = steady();
  await load(page, { state: st });
  await tab(page, 'more');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#xexp').click()]);
  expect(dl.suggestedFilename()).toBe(`liftlog-export-${TODAY}.json`);
  const file = JSON.parse(readFileSync((await dl.path())!, 'utf8'));
  expect(file).toMatchObject({ app: 'liftlog', format: 'liftlog-export', version: 1, schemaVersion: 1 });
  expect(file.data.days).toEqual(st.days);
  expect(file.data.profile).toEqual(st.profile);
});

test('invalid input is rejected and nothing is written', async ({ page }) => {
  await load(page, { state: 'steady' });
  const before = await state(page);
  await tab(page, 'more');
  await page.locator('#xtext').fill('{"app":"liftlog","days":{"2026-03-18":{"sets":[{"id":"a","ex":"X","w":"heavy","r":5,"t":1}]}}}');
  await page.locator('#xcheck').click();
  await expect(page.locator('#xpreview')).toHaveText('Can’t import: 2026-03-18: weight and reps must be numbers.');
  await expect(page.locator('#xmerge')).toHaveCount(0);
  expect(await state(page)).toEqual(before);
});

test('preview shows counts; merge auto-exports first, then unites the data', async ({ page }) => {
  const st = steady();
  await load(page, { state: st });
  await tab(page, 'more');
  await page.locator('#xtext').fill(JSON.stringify(other));
  await page.locator('#xcheck').click();
  expect(await text(page, '#xpreview')).toMatchSnapshot('preview.txt');
  expect(await state(page)).toEqual(st); // preview writes nothing
  const [auto] = await Promise.all([page.waitForEvent('download'), page.locator('#xmerge').click()]);
  expect(auto.suggestedFilename()).toBe(`auto-before-import-liftlog-export-${TODAY}.json`);
  expect(JSON.parse(readFileSync((await auto.path())!, 'utf8')).data.days).toEqual(st.days);
  expect(await toast(page)).toBe('Data merged');
  const now = await state(page);
  expect(Object.keys(now.days).length).toBe(Object.keys(st.days).length + 2);
  expect(now.days['2025-11-03']).toEqual(other.days['2025-11-03']);
  expect(now.units).toBe('lb'); // merge keeps device preferences
  expect(now.routines).toEqual(other.routines);
  for (const [d, day] of Object.entries(st.days)) expect(now.days[d]).toEqual(day);
});

test('replace asks for confirmation, auto-exports, then swaps the data', async ({ page }) => {
  await load(page, { state: 'steady' });
  await tab(page, 'more');
  await page.locator('#xtext').fill(JSON.stringify(other));
  await page.locator('#xcheck').click();
  await page.locator('#xreplace').click();
  await expect(page.locator('#cmsg')).toHaveText('Replace all your data with this file? An export of your current data is saved first.');
  const [auto] = await Promise.all([page.waitForEvent('download'), confirmYes(page)]);
  expect(auto.suggestedFilename()).toMatch(/^auto-before-import-/);
  expect(await toast(page)).toBe('Data replaced');
  const now = await state(page);
  expect(now.days).toEqual(other.days);
  expect(now.units).toBe('kg');
  expect(now.status).toEqual(other.status);
});

test('cancel on the replace confirmation changes nothing', async ({ page }) => {
  await load(page, { state: 'steady' });
  const before = await state(page);
  await tab(page, 'more');
  await page.locator('#xtext').fill(JSON.stringify(other));
  await page.locator('#xcheck').click();
  await page.locator('#xreplace').click();
  await page.locator('#cno').click();
  expect(await state(page)).toEqual(before);
});

test('import a file through the file picker', async ({ page }) => {
  await load(page, { state: 'empty' });
  await tab(page, 'more');
  await page.locator('#xfile').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
  await expect(page.locator('#xpreview')).toContainText('Backup file');
  await Promise.all([page.waitForEvent('download'), page.locator('#xmerge').click()]);
  expect(Object.keys((await state(page)).days)).toHaveLength(2);
});
