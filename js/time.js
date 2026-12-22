// A "day id" is the calendar date in the game's time zone, as 'YYYY-MM-DD'.
import { TIME_ZONE } from './config.js';

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
export function dayId(ms = Date.now()) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(new Date(ms))) p[type] = value;
  return `${p.year}-${p.month}-${p.day}`;
}

const utc = (id) => { const [y, m, d] = id.split('-').map(Number); return Date.UTC(y, m - 1, d, 12); };
export function addDays(id, n) { return new Date(utc(id) + n * 864e5).toISOString().slice(0, 10); }
export function daysBetween(a, b) { return Math.round((utc(b) - utc(a)) / 864e5); }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function dayLabel(id) {
  const t = new Date(utc(id));
  return `${WEEKDAYS[t.getUTCDay()]}, ${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}`;
}
