/** Local-calendar date helpers ("YYYY-MM-DD" strings), identical to legacy semantics. */
export const DAY_MS = 864e5;

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const toYmd = (d: Date) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
/** Monday of the week containing `d`, as a Date at local midnight. */
export const weekStart = (d: string) => {
  const x = parseYmd(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
export const weekKey = (d: string) => toYmd(weekStart(d));
export const daysBetween = (a: string, b: string) => Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / DAY_MS);
export const todayOf = (now: number) => toYmd(new Date(now));
/** The date `n` days before `now` (wall-clock subtraction, as legacy). */
export const daysAgo = (now: number, n: number) => toYmd(new Date(now - n * DAY_MS));
