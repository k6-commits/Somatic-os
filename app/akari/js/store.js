// The record, kept on this phone only (localStorage). Every change goes through a pure
// function here that returns a new copy, so screens never edit the data directly.

import { ASKS, FEEL, GROUP, PART, RESULTS, SINCE, SO, TESTS, has } from './parts.js';
import { isKey } from './dates.js';

export const STORAGE_KEY = 'karada-no-akari:data:v1';
export const SLEEP_MAX = 14 * 60;
export const WISHES = ['quiet', 'hand', 'food', 'none'];

export function emptyData() {
  return {
    v: 1,
    settings: { startedAt: null, name: '', age: '', trusted: { name: '', tel: '' } },
    days: {},
    // What the person chose to say. Null means "not chosen": the screens then suggest from the record.
    tell: { since: null, group: null, feel: null, so: null, asks: [], tests: [], result: null },
    // The days of a visit, with the doctor's words if they were kept.
    visits: [],
    next: null,
  };
}

export function emptyDay() {
  return { sleep: null, calm: null, marks: [], wish: null };
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);
const text = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
const iso = (x) => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? x : null);
const pick = (list, x) => (has(list, x) ? x : null);

export function cleanSleep(x) {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > SLEEP_MAX) return null;
  return Math.round(x / 10) * 10;
}

function normalizeDay(raw) {
  const day = emptyDay();
  if (!isObj(raw)) return day;
  day.sleep = cleanSleep(raw.sleep);
  day.marks = arr(raw.marks)
    .filter((m) => isObj(m) && PART[m.part])
    .map((m) => ({ part: m.part, feel: FEEL[m.feel] ? m.feel : null, at: iso(m.at) }));
  day.calm = day.marks.length ? null : iso(raw.calm);
  if (isObj(raw.wish) && WISHES.includes(raw.wish.id)) day.wish = { id: raw.wish.id, at: iso(raw.wish.at), seen: iso(raw.wish.seen) };
  return day;
}

/** Fill in anything missing or malformed so the screens can trust the shape. */
export function normalize(raw) {
  const data = emptyData();
  if (!isObj(raw)) return data;
  const s = isObj(raw.settings) ? raw.settings : {};
  const trusted = isObj(s.trusted) ? s.trusted : {};
  data.settings = {
    startedAt: iso(s.startedAt),
    name: text(s.name, 20),
    age: /^\d{1,3}$/.test(String(s.age ?? '')) ? String(s.age) : '',
    trusted: { name: text(trusted.name, 20), tel: text(trusted.tel, 20) },
  };
  if (isObj(raw.days)) for (const [key, day] of Object.entries(raw.days)) if (isKey(key)) data.days[key] = normalizeDay(day);
  const t = isObj(raw.tell) ? raw.tell : {};
  data.tell = {
    since: pick(SINCE, t.since),
    group: GROUP[t.group] ? t.group : null,
    feel: FEEL[t.feel] ? t.feel : null,
    so: pick(SO, t.so),
    asks: ASKS.map((a) => a.id).filter((id) => arr(t.asks).includes(id)),
    tests: TESTS.map((x) => x.id).filter((id) => arr(t.tests).includes(id)),
    result: pick(RESULTS, t.result),
  };
  const seen = new Set();
  data.visits = arr(raw.visits)
    .filter((v) => isObj(v) && isKey(v.key) && !seen.has(v.key) && seen.add(v.key))
    .map((v) => ({ key: v.key, said: text(v.said, 200) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
  data.next = typeof raw.next === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw.next) && iso(raw.next) ? raw.next : null;
  return data;
}

/** Read the saved data. If it cannot be parsed, keep a copy aside and start fresh. */
export function load(storage) {
  let raw = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { data: emptyData(), error: 'unavailable' };
  }
  if (!raw) return { data: emptyData(), error: null };
  try {
    return { data: normalize(JSON.parse(raw)), error: null };
  } catch {
    try {
      storage.setItem(`${STORAGE_KEY}:broken:${Date.now()}`, raw);
    } catch {
      /* nothing more we can do */
    }
    return { data: emptyData(), error: 'broken' };
  }
}

export function save(data, storage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

const clone = (x) => JSON.parse(JSON.stringify(x));

function editDay(data, key, fn) {
  const next = clone(data);
  const day = normalizeDay(next.days[key]);
  fn(day);
  const empty = day.sleep === null && !day.calm && !day.marks.length && !day.wish;
  if (empty) delete next.days[key];
  else next.days[key] = day;
  return next;
}

const isMark = (part, at) => (m) => m.part === part && m.at === at;

/** Light a lamp. `at` is null when it is added to a past day, where the time is not known. */
export function addMark(data, key, part, at, feel = null) {
  if (!PART[part]) return data;
  return editDay(data, key, (day) => {
    const same = day.marks.find(isMark(part, at));
    if (same) same.feel = feel || same.feel;
    else day.marks.push({ part, feel, at });
    day.calm = null;
  });
}

export function setFeel(data, key, part, at, feel) {
  return editDay(data, key, (day) => {
    const m = day.marks.find(isMark(part, at));
    if (m) m.feel = FEEL[feel] ? feel : null;
  });
}

export function removeMark(data, key, part, at) {
  return editDay(data, key, (day) => {
    day.marks = day.marks.filter((m) => !isMark(part, at)(m));
  });
}

export function setSleep(data, key, minutes) {
  return editDay(data, key, (day) => {
    day.sleep = cleanSleep(minutes);
  });
}

/** "Nothing hurts today": as useful to a doctor as a lamp. A lit lamp takes it back. */
export function setCalm(data, key, at) {
  return editDay(data, key, (day) => {
    day.calm = day.marks.length ? null : at;
  });
}

export function setWish(data, key, id, at) {
  return editDay(data, key, (day) => {
    day.wish = id ? { id, at, seen: null } : null;
  });
}

export function seeWish(data, key, at) {
  return editDay(data, key, (day) => {
    if (day.wish) day.wish.seen = at;
  });
}

export function setTell(data, patch) {
  return normalize({ ...clone(data), tell: { ...data.tell, ...patch } });
}

const flip = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
export const flipAsk = (data, id) => setTell(data, { asks: flip(data.tell.asks, id) });
export const flipTest = (data, id) => setTell(data, { tests: flip(data.tell.tests, id) });

/** The visit is over: remember the day, so the time before and after can be compared. */
export function addVisit(data, key) {
  if (data.visits.some((v) => v.key === key)) return data;
  return normalize({ ...clone(data), visits: [...data.visits, { key, said: '' }] });
}

export function setSaid(data, key, said) {
  return normalize({ ...clone(data), visits: data.visits.map((v) => (v.key === key ? { ...v, said } : v)) });
}

export function removeVisit(data, key) {
  return normalize({ ...clone(data), visits: data.visits.filter((v) => v.key !== key) });
}

export function setNext(data, next) {
  return normalize({ ...clone(data), next });
}

export function updateSettings(data, patch) {
  return normalize({ ...clone(data), settings: { ...data.settings, ...patch } });
}

export function exportText(data, nowIso) {
  return JSON.stringify({ app: 'karada-no-akari', exportedAt: nowIso, data }, null, 2);
}

/** Parse a file made by exportText. Throws if it is not one. */
export function parseImport(source) {
  const obj = JSON.parse(source);
  if (!isObj(obj) || obj.app !== 'karada-no-akari' || !isObj(obj.data) || obj.data.v !== 1 || !isObj(obj.data.days)) throw new Error('format');
  return normalize(obj.data);
}
