// Date helpers. Everything uses the phone's local time.
// A day starts at 05:00, so a lamp lit at 2:40 still belongs to the day before.

export const DAY_START_HOUR = 5;
export const NIGHT_START_HOUR = 22;
export const WEEKDAY = ['日', '月', '火', '水', '木', '金', '土'];

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date to 'YYYY-MM-DD'. */
export function keyOf(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DD' to a Date at local midnight. */
export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isKey(x) {
  return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && keyOf(parseKey(x)) === x;
}

/** The day that `now` belongs to. */
export function dayKey(now = new Date()) {
  const d = new Date(now.getTime());
  if (d.getHours() < DAY_START_HOUR) d.setDate(d.getDate() - 1);
  return keyOf(d);
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}

/** Whole days from a to b (b − a). */
export function diffDays(a, b) {
  const utc = (key) => {
    const d = parseKey(key);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((utc(b) - utc(a)) / 86400000);
}

export function isNight(now = new Date()) {
  const h = now.getHours();
  return h >= NIGHT_START_HOUR || h < DAY_START_HOUR;
}

export const weekdayOf = (key) => WEEKDAY[parseKey(key).getDay()];
export const dayNumber = (key) => parseKey(key).getDate();

export function md(key) {
  const d = parseKey(key);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** '12/10', where there is little room. */
export const slash = (key) => `${parseKey(key).getMonth() + 1}/${dayNumber(key)}`;

export const mdw = (key) => `${md(key)}（${weekdayOf(key)}）`;

/** '12月10日から23日まで', or with both months when they differ. */
export function span(from, to) {
  if (from === to) return md(from);
  const same = parseKey(from).getMonth() === parseKey(to).getMonth();
  return `${md(from)}から${same ? `${dayNumber(to)}日` : md(to)}まで`;
}

/** The time on a clock: '3:12'. */
export function hm(at) {
  const d = at instanceof Date ? at : new Date(at);
  return `${d.getHours()}:${pad(d.getMinutes())}`;
}

/** How people say an hour at night: '夜中の3時', '夜の11時'. */
export function hourWords(at) {
  const h = (at instanceof Date ? at : new Date(at)).getHours();
  if (h < DAY_START_HOUR) return h === 0 ? '夜中の12時' : `夜中の${h}時`;
  if (h < 11) return `朝の${h}時`;
  if (h < 18) return h === 12 ? '昼の12時' : h < 12 ? `昼の${h}時` : `昼の${h - 12}時`;
  return `夜の${h - 12}時`;
}

/** Compact date for file names: 'YYYYMMDD'. */
export const compact = (key) => key.replaceAll('-', '');

/** Minutes as words: '5時間26分'. */
export function sleepWords(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  return m ? `${h}時間${m}分` : `${h}時間`;
}

/** Minutes as on a clock: '5:26'. */
export const sleepClock = (min) => `${Math.floor(min / 60)}:${pad(min % 60)}`;
