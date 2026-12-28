/** Locale date labels used across tabs (default locale, as legacy). */
import { parseYmd } from '../domain/dates';
export { fmt } from '../domain/format';

const label = (d: string, o: Intl.DateTimeFormatOptions) => parseYmd(d).toLocaleDateString(undefined, o);
/** "Wednesday, Mar 18" */
export const longDay = (d: string) => label(d, { weekday: 'long', month: 'short', day: 'numeric' });
/** "Wed, Mar 18" */
export const shortDay = (d: string) => label(d, { weekday: 'short', month: 'short', day: 'numeric' });
/** "Mar 18" */
export const monthDay = (d: string) => label(d, { month: 'short', day: 'numeric' });
/** "Mar 18, 26" */
export const monthDayYear = (d: string) => label(d, { month: 'short', day: 'numeric', year: '2-digit' });
/** RIR as shown: 5 and above as "5+" */
export const rirLabel = (rir: number) => (rir >= 5 ? '5+' : String(rir));
