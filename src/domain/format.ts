/** Number/date formatting shared by domain text and UI (default locale, as legacy). */
export const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString();
export const pctSigned = (v: number) => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%';
import { parseYmd } from './dates';
export const monthDay = (d: string) => parseYmd(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
