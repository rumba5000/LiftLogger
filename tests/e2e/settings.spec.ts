import type { Page } from '@playwright/test';
import { test, expect, load, state, tab, text, toast, confirmYes } from './helpers';
import { steady, TODAY, addDays, type LegacyState } from '../fixtures/generate';

const FLAGS = [
  'session',
  'wake',
  'rest',
  'types',
  'rir',
  'ss',
  'notes',
  'plates',
  'expages',
  'insights',
  'movers',
  'e1x',
  'records',
  'effort',
  'dist',
  'balance',
  'duration',
  'strend',
  'report',
  'rank',
  'ffmi',
  'focus',
  'conf',
];

function flagState(): LegacyState {
  const st = steady();
  st.routines = [
    {
      name: 'Upper',
      items: [
        { ex: 'Butterfly', sets: 2, w: 190, r: 5, note: 'Chest fly', ss: true },
        { ex: 'Incline Dumbbell Press', sets: 2, w: 70, r: 5, note: '' },
        { ex: 'Wide-Grip Lat Pulldown', sets: 2, w: 155, r: 7, note: 'Pulldowns' },
      ],
    },
    { name: 'Lower', items: [{ ex: 'Leg Press', sets: 2, w: 230, r: 6, note: '' }] },
  ];
  return st;
}

async function routineOpen(p: Page) {
  await tab(p, 'log');
  if (!(await p.locator('#rchips [data-r="0"].on').count())) await p.locator('#rchips [data-r="0"]').click();
}
const vis = (p: Page, sel: string) => p.locator(sel).first().isVisible();

/** Returns whether the flag's UI is currently visible (null = no direct DOM signal). */
const PROBES: Record<string, (p: Page) => Promise<boolean | null>> = {
  session: async p => (await routineOpen(p), vis(p, '#startBtn')),
  wake: async () => null,
  rest: async p => {
    await routineOpen(p);
    await p.locator('#redit').click();
    const v = await vis(p, '[data-rest="0"]');
    await p.locator('#redit').click();
    return v;
  },
  types: async p => (await routineOpen(p), p.locator('#rbody [data-pt="0:0"]').isEnabled()),
  rir: async p => (await routineOpen(p), vis(p, '[data-pq="0:0"]')),
  ss: async p => (await routineOpen(p), vis(p, '.ssl')),
  notes: async p => (await routineOpen(p), vis(p, '.note.pin')),
  plates: async p => (await routineOpen(p), vis(p, '#platesBtn')),
  expages: async p => {
    await routineOpen(p);
    await p.locator('#rbody .exl').first().click();
    const v = await p.locator('#sheet').isVisible();
    if (v) await p.locator('#sheetX').click();
    return v;
  },
  insights: async p => (await tab(p, 'prog'), vis(p, '#insights')),
  movers: async p => (await tab(p, 'prog'), vis(p, '#movers')),
  e1x: async p => (await tab(p, 'prog'), vis(p, '#e1box')),
  records: async p => (await tab(p, 'prog'), vis(p, '#precs')),
  effort: async p => (await tab(p, 'prog'), vis(p, '#peffort')),
  dist: async p => (await tab(p, 'prog'), vis(p, '#pdist')),
  balance: async p => (await tab(p, 'prog'), vis(p, '#pbal')),
  duration: async p => (await tab(p, 'prog'), vis(p, '#pdur')),
  strend: async p => (await tab(p, 'prog'), vis(p, '#pstr')),
  report: async p => (await tab(p, 'prog'), vis(p, '#prep')),
  rank: async p => vis(p, '#tabs [data-t=rank]'),
  ffmi: async p => (await tab(p, 'rank'), vis(p, '#ffmi')),
  focus: async p => (await tab(p, 'rank'), vis(p, '#rkhero .t-note')),
  conf: async p => (await tab(p, 'rank'), vis(p, '.cfw')),
};

const persisted = (s: LegacyState) => JSON.stringify({ days: s.days, routines: s.routines, profile: s.profile, status: s.status, units: s.units });

test.describe('feature toggles', () => {
  test('feature list, defaults and dependency notes', async ({ page }) => {
    await load(page, { state: flagState() });
    await tab(page, 'more');
    expect(await text(page, '#feats')).toMatchSnapshot('feats.txt');
    const checked = await page
      .locator('#feats [data-f]')
      .evaluateAll(bs => bs.map(b => `${b.getAttribute('data-f')}=${b.getAttribute('aria-checked')}`).join('\n'));
    expect(checked + '\n').toMatchSnapshot('feats-defaults.txt');
  });

  for (const k of FLAGS) {
    test(`toggle ${k}: off hides UI only, data kept; on restores`, async ({ page }) => {
      const initial = flagState();
      if (k === 'rest') initial.feat = { rest: true };
      await load(page, { state: initial });
      const before = persisted(await state(page));
      const visOn = await PROBES[k](page);
      if (visOn !== null) expect(visOn, `${k} visible when on`).toBe(true);
      await tab(page, 'more');
      const name = (await page.locator(`#feats [data-f="${k}"]`).getAttribute('aria-label'))!;
      await page.locator(`#feats [data-f="${k}"]`).click();
      expect(await toast(page)).toBe(`${name} off`);
      expect((await state(page)).feat![k]).toBe(false);
      await expect(page.locator('body')).toHaveClass(new RegExp(`(^|\\s)no-${k}(\\s|$)`));
      const visOff = await PROBES[k](page);
      if (visOff !== null) expect(visOff, `${k} hidden when off`).toBe(false);
      expect(persisted(await state(page))).toBe(before);
      await tab(page, 'more');
      await page.locator(`#feats [data-f="${k}"]`).click();
      expect((await state(page)).feat![k]).toBe(true);
      await expect(page.locator('body')).not.toHaveClass(new RegExp(`(^|\\s)no-${k}(\\s|$)`));
      if (visOn !== null) expect(await PROBES[k](page)).toBe(true);
      expect(persisted(await state(page))).toBe(before);
    });
  }

  test('dependencies: session off disables wake; rank off hides tab and disables ffmi/focus/conf', async ({ page }) => {
    await load(page, { state: flagState() });
    await tab(page, 'more');
    await page.locator('#feats [data-f="session"]').click();
    await expect(page.locator('#feats [data-f="wake"]')).toBeDisabled();
    expect(await text(page, '#feats .feat:has([data-f="wake"])')).toMatchSnapshot('wake-needs-session.txt');
    await page.locator('#feats [data-f="rank"]').click();
    for (const k of ['ffmi', 'focus', 'conf']) await expect(page.locator(`#feats [data-f="${k}"]`)).toBeDisabled();
    await expect(page.locator('#tabs [data-t=rank]')).toBeHidden();
    await expect(page.locator('#tabs')).toHaveAttribute('style', /grid-template-columns: repeat\(4, 1fr\)/);
    await tab(page, 'prog');
    await expect(page.locator('#pstr')).toBeHidden();
  });

  test('wake lock requested on session start only when session+wake are on', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__wake = [];
      Object.defineProperty(navigator, 'wakeLock', {
        value: {
          request: async (t: string) => {
            (window as any).__wake.push(t);
            return { release: async () => (window as any).__wake.push('release') };
          },
        },
      });
    });
    await load(page, { state: flagState() });
    await routineOpen(page);
    await page.locator('#startBtn').click();
    await expect.poll(() => page.evaluate(() => (window as any).__wake)).toEqual(['screen']);
    await page.locator('#finishBtn').click();
    await page.locator('#sdone').click();
    await expect.poll(() => page.evaluate(() => (window as any).__wake)).toEqual(['screen', 'release']);
  });

  test('flags from storage apply on load (legacy S.feat)', async ({ page }) => {
    await load(page, { state: { ...flagState(), feat: { rir: false, insights: false, rank: false } } });
    await expect(page.locator('body')).toHaveClass(/no-rir/);
    await expect(page.locator('body')).toHaveClass(/no-insights/);
    await expect(page.locator('#tabs [data-t=rank]')).toBeHidden();
  });
});

test.describe('status context', () => {
  test('goal, vacation, fasting are dated; history and removal; insights context', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'more');
    expect(await text(page, '#tab-more .card >> nth=0')).toMatchSnapshot('status-initial.txt');
    await expect(page.locator('#sdate')).toHaveValue(TODAY);
    const d = addDays(TODAY, -3);
    await page.locator('#sdate').fill(d);
    await page.locator('#sgoal [data-g="cut"]').click();
    expect(await toast(page)).toBe('Status updated from Mar 15');
    await page.locator('[data-sf="vac"]').click();
    await page.locator('[data-sf="fast"]').click();
    let st = (await state(page)).status!;
    expect(st.find(e => e.d === d)).toEqual({ goal: 'cut', vac: true, fast: true, d });
    expect(st).toHaveLength(3);
    expect(await text(page, '#shist')).toMatchSnapshot('status-history.txt');
    await expect(page.locator('[data-sf="vac"]')).toHaveAttribute('aria-checked', 'true');
    await tab(page, 'prog');
    expect((await text(page, '#insights')).split('\n')[1]).toBe(
      'Context: Cutting, on vacation, fasting since Mar 15. Multi-week patterns only. Treat them as leads to check, not verdicts.',
    );
    await tab(page, 'more');
    await page.locator(`[data-sx="${d}"]`).click();
    st = (await state(page)).status!;
    expect(st.map(e => e.d)).toEqual(steady().status!.map(e => e.d));
  });

  test('no status yet: insights suggests setting it', async ({ page }) => {
    await load(page, { state: { ...steady(), status: undefined } });
    await tab(page, 'prog');
    expect((await text(page, '#insights')).split('\n')[1]).toMatch(/^Set your status in Settings for better context\. /);
    await tab(page, 'more');
    await expect(page.locator('#sgoal .on')).toHaveText('Not tracking calories');
  });
});

test.describe('units, previous column, backup', () => {
  test('units switch labels only, numbers unchanged', async ({ page }) => {
    await load(page, { state: 'steady' });
    const before = (await state(page)).days;
    await tab(page, 'more');
    await page.locator('#units [data-u="kg"]').click();
    expect((await state(page)).units).toBe('kg');
    expect((await state(page)).days).toEqual(before);
    await tab(page, 'rank');
    await expect(page.locator('#hcm')).toHaveValue('178');
    await expect(page.locator('label[for=pbw] .u')).toHaveText('kg');
  });

  test('previous column mode persists', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'more');
    await expect(page.locator('#pmode [data-p="same"]')).toHaveClass(/on/);
    await page.locator('#pmode [data-p="any"]').click();
    expect((await state(page)).prevMode).toBe('any');
  });

  test('copy backup (v3 shape) and restore it', async ({ page }) => {
    const st = steady();
    await load(page, { state: st });
    await tab(page, 'more');
    await page.locator('#cpy').click();
    expect(await toast(page)).toBe('Backup copied');
    const b = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    expect(Object.keys(b)).toEqual(['app', 'v', 'units', 'days', 'routines', 'profile', 'features', 'status']);
    expect(b.days).toEqual(st.days);
    expect(JSON.stringify({ ...b, days: undefined }, null, 1)).toMatchSnapshot('backup-meta.json');
    // restore a different backup
    const other = {
      app: 'liftlog',
      v: 3,
      units: 'kg',
      days: { '2026-01-05': { sets: [{ id: 'x', ex: 'Leg Press', w: 100, r: 10, t: 5 }], rt: 'Lower', note: 'n', dur: 50 } },
      routines: [{ name: 'A', items: [] }],
      profile: { sex: 'f', bw: 60, h: 160, bf: 25, log: [] },
      features: { rir: false },
      status: [{ d: '2026-01-01', goal: 'cut', vac: false, fast: false }],
    };
    await page.locator('#imp').fill('{"nope":1}');
    await page.locator('#impBtn').click();
    expect(await toast(page)).toBe('That doesn’t look like a backup');
    await page.locator('#imp').fill(JSON.stringify(other));
    await page.locator('#impBtn').click();
    await expect(page.locator('#cmsg')).toHaveText('Replace everything with this backup?');
    await confirmYes(page);
    expect(await toast(page)).toBe('Backup restored');
    const now = await state(page);
    expect(now.days).toEqual(other.days);
    expect(now.units).toBe('kg');
    expect(now.routines).toEqual(other.routines);
    expect(now.profile).toEqual(other.profile);
    expect(now.feat).toEqual(other.features);
    expect(now.status).toEqual(other.status);
    await expect(page.locator('#imp')).toHaveValue('');
  });

  test('download needs the runtime', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'more');
    await page.locator('#exp').click();
    expect(await toast(page)).toBe('Download not available here; use Copy');
  });

  test('clear all data and load sample data', async ({ page }) => {
    await load(page, { state: 'steady' });
    await tab(page, 'more');
    await page.locator('#wipe').click();
    await expect(page.locator('#cmsg')).toHaveText('Delete every logged set?');
    await confirmYes(page);
    expect(await toast(page)).toBe('Cleared');
    expect((await state(page)).days).toEqual({});
    expect((await state(page)).profile).toBeTruthy(); // profile is kept
    await page.locator('#demo').click();
    await expect(page.locator('#cmsg')).toHaveText('Replace your log with 10 weeks of sample workouts?');
    await confirmYes(page);
    expect(await toast(page)).toBe('Sample data loaded');
    const days = (await state(page)).days;
    expect(Object.keys(days).length).toBeGreaterThan(20);
    expect(Object.values(days).every(d => d.rt === '' && d.sets.length === 12)).toBe(true);
  });
});
