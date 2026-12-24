// The fourteen days, as facts. The phone and the doctor's screen both use this file:
// recordOf() makes the record from the phone's data, code.js carries it through a QR code,
// and everything below reads the record. Nothing here names an illness or gives a score.

import { ASKS, FEEL, GROUP, GROUPS, PART, PARTS, RESULTS, SINCE, SO, TESTS, nameOf } from './parts.js';
import { NIGHT_START_HOUR, DAY_START_HOUR, addDays, dayNumber, diffDays, sleepWords, span, weekdayOf } from './dates.js';

export const DAYS = 14;
const MIN_EACH = 3;
const SHORT_NIGHT = 360;
const CLEAR_GAP = 45;

const isDayUsed = (day) => Boolean(day && (day.marks.length || day.sleep !== null || day.calm));
const atNight = (iso) => {
  if (!iso) return false;
  const h = new Date(iso).getHours();
  return h >= NIGHT_START_HOUR || h < DAY_START_HOUR;
};

/** The feeling chosen most often, the later one on a tie. Marks without a word do not count. */
export function commonFeel(marks) {
  const n = {};
  let best = null;
  for (const m of marks) {
    if (!m.feel) continue;
    n[m.feel] = (n[m.feel] || 0) + 1;
    if (best === null || n[m.feel] >= n[best]) best = m.feel;
  }
  return best;
}

/**
 * The last fourteen days up to today. Today is left out while nothing is recorded yet,
 * so a morning at the clinic does not begin with an empty column. Days before the first
 * record are left out too: they were not lived with this app.
 */
export function recordOf(data, today) {
  const end = isDayUsed(data.days[today]) ? today : addDays(today, -1);
  const used = Object.keys(data.days).filter((k) => k <= end && diffDays(k, end) < DAYS && isDayUsed(data.days[k])).sort();
  const start = used.length ? used[0] : end;
  return between(data, start, used.length ? diffDays(start, end) + 1 : 0, today);
}

/** The record of `n` days from `start`, as told on the day `today`. */
export function between(data, start, n, today = addDays(start, Math.max(0, n - 1))) {
  const days = [];
  const marks = {};
  let nights = 0;
  for (let i = 0; i < n; i++) {
    const day = data.days[addDays(start, i)];
    const list = day ? day.marks : [];
    days.push({ sleep: day ? day.sleep : null, parts: PARTS.filter((p) => list.some((m) => m.part === p.id)).map((p) => p.id), seen: isDayUsed(day) });
    for (const m of list) (marks[PART[m.part].group] = marks[PART[m.part].group] || []).push(m);
    if (list.some((m) => atNight(m.at))) nights += 1;
  }
  const feels = {};
  for (const [g, list] of Object.entries(marks)) {
    const f = commonFeel(list);
    if (f) feels[g] = f;
  }
  const { asks, tests, result, ...words } = data.tell;
  const record = { start, days, nights, feels, tell: null, asks: [...asks], tests: [...tests], result };
  record.tell = suggest(record, words, today);
  return record;
}

/** Since when, in the words people use. The record itself never reaches further back than two weeks. */
const sinceWords = (daysAgo) => (daysAgo >= 12 ? 'w2' : daysAgo >= 6 ? 'w1' : daysAgo >= 2 ? 'd3' : daysAgo === 1 ? 'y' : 't');

/** The sentence to say: the person's own choice, and only what the record shows where nothing was chosen. */
export function suggest(record, words, today) {
  const { groups, sleep } = summary(record);
  const group = words.group || (groups.length ? groups[0].id : null);
  if (!group) return null;
  const lit = groups.find((g) => g.id === group);
  return {
    since: words.since || sinceWords(lit ? diffDays(addDays(record.start, lit.on.indexOf(true)), today) : 2),
    group,
    feel: words.feel || record.feels[group] || 'nazo',
    so: words.so || (sleep.n >= MIN_EACH && sleep.avg < SHORT_NIGHT ? 'sleep' : 'hard'),
  };
}

/** Counts per part, most days first; the body's order from head to foot breaks a tie. */
export function summary(record) {
  const n = record.days.length;
  const to = addDays(record.start, Math.max(0, n - 1));
  const cols = record.days.map((d, i) => {
    const key = addDays(record.start, i);
    return { key, day: dayNumber(key), weekday: weekdayOf(key), sleep: d.sleep, seen: d.seen, parts: d.parts };
  });
  const groups = GROUPS.map((g) => {
    const on = record.days.map((d) => d.parts.some((p) => PART[p].group === g.id));
    const side = (s) => record.days.filter((d) => d.parts.some((p) => PART[p].group === g.id && PART[p].name.startsWith(s))).length;
    return { id: g.id, name: g.name, on, n: on.filter(Boolean).length, left: side('左'), right: side('右'), feel: record.feels[g.id] || null };
  }).filter((g) => g.n > 0);
  groups.sort((a, b) => b.n - a.n);
  const slept = record.days.map((d) => d.sleep).filter((s) => s !== null);
  return {
    from: record.start,
    to,
    n,
    seen: record.days.filter((d) => d.seen).length,
    span: n ? span(record.start, to) : '',
    cols,
    groups,
    sleep: { n: slept.length, avg: slept.length ? Math.round(slept.reduce((a, b) => a + b, 0) / slept.length) : null },
    nights: record.nights,
  };
}

/** How many days each single part was lit, for the figures. */
export function partDays(record) {
  const out = {};
  for (const d of record.days) for (const p of d.parts) out[p] = (out[p] || 0) + 1;
  return out;
}

/** How strongly a part shows on a figure: 1 of 14 days is a trace, 8 or more is full. */
export function strength(days, n) {
  if (!days) return 0;
  const steps = [0, 0.14, 0.24, 0.38, 0.52, 0.68, 0.84, 0.9, 0.96];
  const even = (days * DAYS) / Math.max(5, Math.min(DAYS, n));
  const i = Math.min(8, even);
  const low = Math.floor(i);
  return Number((steps[low] + (steps[Math.min(8, low + 1)] - steps[low]) * (i - low)).toFixed(3));
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/**
 * What the days with this part have in common, if anything. It only compares the night before,
 * needs at least three nights on each side, and says so when nothing can be said.
 */
export function finding(record, groupId) {
  const { name } = GROUP[groupId];
  const g = summary(record).groups.find((x) => x.id === groupId);
  if (!g) return { kind: 'none', title: `${name}は、まだ\nともっていません。`, sub: '', line: '' };
  const withPart = [];
  const without = [];
  record.days.forEach((d, i) => {
    if (d.sleep !== null) (g.on[i] ? withPart : without).push(d.sleep);
  });
  const total = record.days.filter((d) => d.seen).length;
  if (withPart.length >= MIN_EACH && without.length >= MIN_EACH) {
    const longest = Math.max(...withPart);
    if (withPart.length === g.n && longest < Math.min(...without) && longest <= SHORT_NIGHT) {
      const upTo = sleepWords(longest);
      return {
        kind: 'short',
        title: `${name}がともるのは、\nねむれなかった日。`,
        sub: `${g.n}日とも、前の晩は\n${upTo}までしか\nねむれていません。`,
        line: `${name}がつらかった${g.n}日は、どれも、前の晩の睡眠が${upTo}まで。`,
      };
    }
    const gap = Math.round((mean(without) - mean(withPart)) / 10) * 10;
    if (Math.abs(gap) >= CLEAR_GAP) {
      const by = sleepWords(Math.abs(gap));
      const less = gap > 0;
      return {
        kind: less ? 'less' : 'more',
        title: `${name}がともるのは、\nねむりが${less ? '短い' : '長い'}日。`,
        sub: `前の晩のねむりが、\n平均で${by}、\n${less ? '短め' : '長め'}です。`,
        line: `${name}がつらかった日は、前の晩の睡眠が、ほかの日より平均${by}${less ? '短い' : '長い'}。`,
      };
    }
    return {
      kind: 'even',
      title: `${name}は、${g.n}日。\nねむりとは、別のよう。`,
      sub: '前の晩のねむりに、\n大きなちがいは\nありません。',
      line: `${name}がつらかったのは、${total}日のうち${g.n}日。前の晩の睡眠に、大きな差はありません。`,
    };
  }
  return {
    kind: 'wait',
    title: `${name}は、${g.n}日。\n理由は、まだ不明。`,
    sub: 'あと何日か、\nようすを見ます。',
    line: `${name}がつらかったのは、記録した${total}日のうち${g.n}日。`,
  };
}

/** '2週間前から、胸が苦しくて、ねむれません。' */
export const phrases = (tell) => (tell ? [`${nameOf(SINCE, tell.since)}から、`, `${GROUP[tell.group].name}が${FEEL[tell.feel].te}、`, `${nameOf(SO, tell.so)}。`] : []);
export const sentence = (tell) => phrases(tell).join('');

/** The line under the sentence: the next most frequent part, and the tests so far. */
export function second(record) {
  const out = [];
  if (record.tell) {
    const next = summary(record).groups.find((g) => g.id !== record.tell.group && g.n >= 2);
    if (next) out.push(`${next.name}も${FEEL[next.feel || 'nazo'].also}。`);
  }
  if (record.result === 'clear') out.push('検査では「異常なし」でした。でも、つらいままです。');
  if (record.result === 'found') out.push('検査で、見つかったことがあります。');
  return out.join('');
}

/** True on the day the comparison becomes possible, and for two weeks after it. */
export function compareReady(data, today) {
  const last = data.visits[data.visits.length - 1];
  if (!last) return false;
  const passed = diffDays(last.key, today) + 1;
  return passed >= DAYS && passed < DAYS * 2;
}

/** Days until the next visit, or null when none is ahead (or today's is already over). */
export function untilVisit(data, today) {
  if (!data.next) return null;
  const n = diffDays(today, data.next.slice(0, 10));
  return n < 0 || (n === 0 && data.visits.some((v) => v.key === today)) ? null : n;
}

export const askNames = (record) => record.asks.map((id) => nameOf(ASKS, id));
export const testNames = (record) => record.tests.map((id) => nameOf(TESTS, id));

/** Plain lines for a clinic's own chart. The person's words, never the name of an illness. */
export function chartLines(record) {
  const s = summary(record);
  const lines = [`【本人の記録】${s.span}（${s.n}日間${s.seen < s.n ? `、うち記録は${s.seen}日` : ''}）`];
  const say = sentence(record.tell);
  if (say) lines.push(`訴え：${say}${second({ ...record, result: null })}`);
  if (s.groups.length) {
    const sides = (g) => (g.left && g.right ? `（左${g.left}・右${g.right}）` : g.left ? '（左）' : g.right ? '（右）' : '');
    lines.push(`つらかった日：${s.groups.map((g) => `${g.name}${g.n}日${sides(g)}`).join('、')}`);
    const felt = s.groups.filter((g) => g.feel).map((g) => `${g.name}は「${FEEL[g.feel].name}」`);
    if (felt.length) lines.push(`感じ方（いちばん多いもの）：${felt.join('、')}`);
  }
  if (s.nights) lines.push(`夜10時から朝5時までにつらかった日：${s.nights}日`);
  if (s.sleep.avg !== null) {
    const f = s.groups.length ? finding(record, record.tell ? record.tell.group : s.groups[0].id) : null;
    const more = f && ['short', 'less', 'more'].includes(f.kind) ? `。${f.line.replace(/。$/, '')}` : '';
    lines.push(`睡眠：平均${sleepWords(s.sleep.avg)}（${s.sleep.n}日ぶん）${more}`);
  }
  if (record.asks.length) lines.push(`きょうの希望：${askNames(record).join('、')}`);
  if (record.tests.length || record.result) {
    const names = testNames(record).join('・');
    const result = nameOf(RESULTS, record.result);
    lines.push(`これまでの検査（本人の話）：${[names, result].filter(Boolean).join('。')}`);
  }
  return lines;
}

/** Fourteen days before a visit and the fourteen from that day on, for the part that was lit most before it. */
export function compare(data, visitKey, today) {
  const before = between(data, addDays(visitKey, -DAYS), DAYS);
  const elapsed = diffDays(visitKey, today) + 1;
  const after = between(data, visitKey, DAYS);
  const b = summary(before);
  const a = summary(after);
  const top = b.groups[0] || a.groups[0] || null;
  const count = (s) => (top ? (s.groups.find((g) => g.id === top.id) || { n: 0 }).n : 0);
  return {
    ready: elapsed >= DAYS,
    left: Math.max(0, DAYS - elapsed),
    until: addDays(visitKey, DAYS - 1),
    group: top ? top.id : null,
    before: { record: before, n: count(b), seen: b.seen, sleep: b.sleep.avg },
    after: { record: after, n: count(a), seen: a.seen, sleep: a.sleep.avg },
  };
}
