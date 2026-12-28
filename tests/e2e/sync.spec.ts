import { test, expect, load, state, tab, toast, cloudLog, lastDay } from './helpers';
import { steady, TODAY, NOW_ISO } from '../fixtures/generate';

const P = 'data/users/u1';
const NOW = new Date(NOW_ISO).getTime();
const noUndefined = (v: unknown) => JSON.stringify(v) === JSON.stringify(JSON.parse(JSON.stringify(v))) && !JSON.stringify(v).includes('undefined');

test.describe('cloud sync via artifact runtime db', () => {
  test('first sync uploads local-only days and missing singleton docs with legacy fields', async ({ page }) => {
    const st = steady();
    await load(page, { state: st, cloud: { remote: {} } });
    await expect(page.locator('#syncNote')).toHaveText('Synced to your Claude account, so it follows you across devices. Keep a backup anyway.');
    await expect.poll(async () => (await cloudLog(page)).length).toBe(Object.keys(st.days).length + 2);
    const log = await cloudLog(page);
    for (const [d, day] of Object.entries(st.days)) {
      const w = log.find(x => x.path === `${P}/${d}`)!;
      expect(w.op).toBe('set');
      const expected: Record<string, unknown> = { date: d, sets: day.sets, rt: day.rt };
      if (day.note) expected.note = day.note;
      if (day.dur) expected.dur = day.dur;
      expect(w.v).toEqual(expected);
      expect(Object.keys(w.v)).toEqual(Object.keys(expected));
    }
    expect(log.find(x => x.path === `${P}/profile`)!.v).toEqual({ profile: st.profile });
    expect(log.find(x => x.path === `${P}/status`)!.v).toEqual({ status: st.status });
    expect(log.some(x => x.path === `${P}/routines` || x.path === `${P}/features`)).toBe(false);
    expect(log.every(x => noUndefined(x.v))).toBe(true);
  });

  test('remote docs win per date; local-only dates are uploaded; singletons replace local', async ({ page }) => {
    const st = steady();
    const d = lastDay(st);
    const remoteDay = { date: d, sets: [{ id: 'r1', ex: 'Leg Press', w: 500, r: 5, rir: 1, t: 7 }], rt: 'Lower', note: 'from phone', dur: 61 };
    const remote = {
      [`${P}/${d}`]: remoteDay,
      [`${P}/2025-12-01`]: { date: '2025-12-01', sets: [{ id: 'r2', ex: 'Butterfly', w: 100, r: 10, t: 8 }], rt: '' },
      [`${P}/routines`]: { routines: [{ name: 'Cloud', items: [] }] },
      [`${P}/profile`]: { profile: { sex: 'f', bw: 140, h: 170, bf: 22, log: [] } },
      [`${P}/features`]: { features: { insights: false } },
      [`${P}/status`]: { status: [{ d: '2026-01-01', goal: 'cut', vac: false, fast: false }] },
    };
    await load(page, { state: st, cloud: { remote } });
    await expect(page.locator('body')).toHaveClass(/no-insights/);
    const s = await state(page);
    expect(s.days[d]).toEqual({ sets: remoteDay.sets, rt: 'Lower', note: 'from phone', dur: 61 });
    expect(s.days['2025-12-01']).toEqual({ sets: remote[`${P}/2025-12-01`].sets, rt: '' });
    expect(s.routines).toEqual([{ name: 'Cloud', items: [] }]);
    expect(s.profile).toEqual(remote[`${P}/profile`].profile);
    expect(s.feat).toEqual({ insights: false });
    expect(s.status).toEqual(remote[`${P}/status`].status);
    const log = await cloudLog(page);
    expect(log.some(x => x.path === `${P}/${d}`)).toBe(false);
    expect(log.filter(x => x.op === 'set').length).toBe(Object.keys(st.days).length - 1);
  });

  test('later remote snapshot updates the open app', async ({ page }) => {
    await load(page, { state: 'empty', cloud: { remote: {} } });
    await page.evaluate(
      ([p, t]) => {
        const c = (window as any).__cloud;
        c.docs.set(`${p}/${t}`, { date: t, sets: [{ id: 'z', ex: 'Butterfly', w: 150, r: 10, t: 1 }], rt: 'Upper' });
        c.emit(p);
      },
      [P, TODAY],
    );
    await expect(page.locator('#daylog')).toContainText('150 × 10');
    expect((await state(page)).days[TODAY]).toEqual({ sets: [{ id: 'z', ex: 'Butterfly', w: 150, r: 10, t: 1 }], rt: 'Upper' });
  });

  test('writes after sync: set, note+dur kept, delete on clear', async ({ page }) => {
    await load(page, { state: 'empty', cloud: { remote: {} } });
    await expect(page.locator('#syncNote')).toContainText('Synced');
    await page.locator('#rchips [data-r="0"]').click();
    await page.locator('#startBtn').click();
    await page.locator('[data-ck="0:0"]').click();
    await expect.poll(async () => (await cloudLog(page)).filter(x => x.path === `${P}/${TODAY}`).length).toBe(1);
    await page.clock.setFixedTime(NOW + 30 * 60_000);
    await page.locator('#finishBtn').click();
    await page.locator('#snote').fill('Solid');
    await page.locator('#sdone').click();
    await expect
      .poll(async () => {
        const w = (await cloudLog(page)).filter(x => x.path === `${P}/${TODAY}`).pop();
        return w && Object.keys(w.v);
      })
      .toEqual(['date', 'sets', 'rt', 'note', 'dur']);
    const last = (await cloudLog(page)).filter(x => x.path === `${P}/${TODAY}`).pop()!;
    expect(last.v).toMatchObject({ date: TODAY, rt: 'Upper', note: 'Solid', dur: 30 });
    await page.locator('[data-clear]').click();
    await page.locator('#cyes').click();
    await page.locator('#cyes').click();
    await expect.poll(async () => (await cloudLog(page)).filter(x => x.path === `${P}/${TODAY}`).pop()!.op).toBe('delete');
  });

  test('routines, features, status and profile writes', async ({ page }) => {
    await load(page, { state: 'steady', cloud: { remote: {} } });
    await expect(page.locator('#syncNote')).toContainText('Synced');
    await page.locator('#redit').click();
    await page.locator('[data-ns="0"]').click();
    await tab(page, 'more');
    await page.locator('#feats [data-f="movers"]').click();
    await page.locator('#sgoal [data-g="bulk"]').click();
    await tab(page, 'rank');
    await page.locator('#pbw').fill('185');
    await page.locator('#psave').click();
    expect(await toast(page)).toBe('Saved');
    await expect
      .poll(async () => (await cloudLog(page)).map(x => x.path.split('/').pop()))
      .toEqual(expect.arrayContaining(['routines', 'features', 'status', 'profile']));
    const log = await cloudLog(page);
    const lastOf = (k: string) => log.filter(x => x.path === `${P}/${k}`).pop()!.v;
    expect(Object.keys(lastOf('routines'))).toEqual(['routines']);
    expect(lastOf('features')).toEqual({ features: { movers: false } });
    expect(Object.keys(lastOf('status'))).toEqual(['status']);
    expect(lastOf('profile').profile.bw).toBe(185);
  });

  test('download backup through the runtime downloads API', async ({ page }) => {
    await load(page, { state: 'steady', cloud: { remote: {} } });
    await tab(page, 'more');
    await page.locator('#exp').click();
    await expect.poll(() => page.evaluate(() => (window as any).__cloud.saves.length)).toBe(1);
    const s = await page.evaluate(() => (window as any).__cloud.saves[0]);
    expect(s.filename).toBe(`liftlog-backup-${TODAY}.json`);
    expect(JSON.parse(s.data).app).toBe('liftlog');
  });
});
