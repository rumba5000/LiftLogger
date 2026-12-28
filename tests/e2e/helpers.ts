import { test as base, expect, type Page } from '@playwright/test';
import { NOW_ISO, SCENARIOS, type LegacyState, type ScenarioName } from '../fixtures/generate';

export const LS_KEY = 'liftlog.v1';

export interface LoadOpts {
  state?: LegacyState | ScenarioName;
  /** extra localStorage keys (liftlog.sess, liftlog.rest, liftlog.clip ...) */
  extra?: Record<string, unknown>;
  now?: string;
  /** install a mock claude.ai artifact runtime (db/user/downloads) */
  cloud?: { remote?: Record<string, unknown> } | false;
}

/** Seed storage once per test (survives reloads), pin the clock and open the app. */
export async function load(page: Page, o: LoadOpts = {}) {
  const state = typeof o.state === 'string' ? SCENARIOS[o.state]() : o.state;
  const seed: Record<string, string> = {};
  if (state) seed[LS_KEY] = JSON.stringify(state);
  for (const [k, v] of Object.entries(o.extra || {})) seed[k] = JSON.stringify(v);
  await page.addInitScript(s => {
    if (!sessionStorage.getItem('__seeded')) {
      localStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      sessionStorage.setItem('__seeded', '1');
    }
  }, seed);
  if (o.cloud) await page.addInitScript(mockRuntime, o.cloud.remote || {});
  await page.clock.setFixedTime(new Date(o.now || NOW_ISO));
  await page.goto('');
  await expect(page.locator('#tabs')).toBeVisible();
}

/** Browser-side mock of the artifact runtime used by legacy: claude.use('db'|'user'|'downloads'). */
function mockRuntime(remote: Record<string, unknown>) {
  const w = window as any;
  const docs = new Map<string, unknown>(Object.entries(remote));
  const log: unknown[] = [];
  let listener: ((snap: unknown) => void) | null = null;
  const snap = (prefix: string) => ({
    metadata: { fromCache: false },
    docs: [...docs].filter(([k]) => k.startsWith(prefix + '/')).map(([, v]) => ({ data: () => structuredClone(v) })),
  });
  w.__cloud = { docs, log, emit: (prefix: string) => listener && listener(snap(prefix)), saves: [] as unknown[] };
  const db = {
    doc: (path: string) => ({
      set: async (v: unknown) => {
        log.push({ op: 'set', path, v: structuredClone(v) });
        docs.set(path, structuredClone(v));
      },
      delete: async () => {
        log.push({ op: 'delete', path });
        docs.delete(path);
      },
    }),
    collection: (prefix: string) => ({
      onSnapshot: (cb: (s: unknown) => void) => {
        listener = cb;
        setTimeout(() => cb(snap(prefix)), 0);
        return () => {};
      },
    }),
  };
  w.claude = {
    use: async (name: string) =>
      name === 'db'
        ? db
        : name === 'user'
          ? { id: async () => 'u1' }
          : name === 'downloads'
            ? {
                save: async (x: unknown) => {
                  w.__cloud.saves.push(x);
                },
              }
            : null,
  };
}

export const cloudLog = (page: Page) => page.evaluate(() => (window as any).__cloud.log as { op: string; path: string; v?: any }[]);

export async function state(page: Page): Promise<LegacyState> {
  return page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), LS_KEY);
}
export async function lsGet(page: Page, key: string) {
  return page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), key);
}

export async function tab(page: Page, t: 'log' | 'prog' | 'body' | 'rank' | 'more') {
  await page.locator(`#tabs [data-t=${t}]`).click();
  await expect(page.locator(`#tab-${t}`)).toBeVisible();
}

/** Visible text of an element, whitespace-normalised per line. */
export async function text(page: Page, sel: string) {
  const t = await page.locator(sel).first().innerText();
  return (
    t
      .split('\n')
      .map(l => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('\n') + '\n'
  );
}

/** Confirm dialog "Yes"/destructive button. */
export async function confirmYes(page: Page) {
  await expect(page.locator('#confirm')).toBeVisible();
  await page.locator('#cyes').click();
}

export async function toast(page: Page) {
  const t = page.locator('#toast.show');
  await expect(t).toBeVisible();
  return (await t.innerText()).replace(/\s*Undo$/, '').trim();
}

/**
 * Canonical SVG markup: comments dropped, attributes sorted and inline styles in CSSOM form, so DOM-equivalent output compares equal
 * whatever renderer produced it (lit adds comment markers and sets bound attributes last). Numbers are
 * rounded so tiny float noise can't flake.
 */
export async function svg(page: Page, sel: string) {
  const h = await page.locator(sel).evaluate(root => {
    const esc = (v: string, q = false) =>
      v
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, q ? '&quot;' : '"');
    const ser = (n: Node): string => {
      if (n.nodeType === 3) return esc(n.textContent || '');
      if (n.nodeType !== 1) return '';
      const e = n as Element;
      const attrs = [...e.attributes]
        .map(a => `${a.name}="${esc(a.name === 'style' ? (e as HTMLElement).style.cssText : a.value, true)}"`)
        .sort()
        .join(' ');
      return `<${e.tagName}${attrs ? ' ' + attrs : ''}>${[...e.childNodes].map(ser).join('')}</${e.tagName}>`;
    };
    return [...root.childNodes].map(ser).join('');
  });
  return h.replace(/-?\d+\.\d{3,}/g, m => (+m).toFixed(2)).replace(/></g, '>\n<') + '\n';
}

/** Every test fails on any uncaught page error. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await use(page);
    expect(errors, 'uncaught page errors').toEqual([]);
  },
});
export { expect };

/** Most recent fixture day strictly before `before`. */
export function lastDay(st: LegacyState, before = '9999') {
  return Object.keys(st.days)
    .filter(d => d < before)
    .sort()
    .pop()!;
}
