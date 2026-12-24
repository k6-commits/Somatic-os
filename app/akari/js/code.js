// The record as one short line of capital letters and digits, for a QR code.
// Fourteen days fit in 90 letters, the most a 33 × 33 code holds at error level M. Only capital
// letters and digits are used, so a clinic's hand-held barcode reader can type it as well.
// It holds dates, places on the body, sleep and the chosen words. Never a name or free text.
//
// Bytes, version 1 ("KA1"):
//   2      first day, counted from 2020-01-01
//   1      number of days (high half) and nights with a mark (low half)
//   3 × n  per day: sleep in tens of minutes, then one bit per part (order of PARTS)
//          sleep 254 = a day with a record but no sleep time, 255 = no record at all
//   2      sentence: since, so | group, feeling (255 255 = none)
//   2      what to ask (bits), tests so far (bits)
//   5      most frequent feeling per group (3 bits each), the result of the tests (2 bits),
//          4 bits to spare, then 1 bit: this is the made-up sample
//   2      CRC-16 of everything before it

import { ASKS, FEELS, GROUPS, PARTS, RESULTS, SINCE, SO, TESTS } from './parts.js';
import { addDays, diffDays, isKey } from './dates.js';

const HEAD = 'KA1';
/** How a doctor's word begins, so that the phone knows it from any other QR code. */
export const FROM_DOCTOR = '先生から：';
const EPOCH = '2020-01-01';
const MAX_DAYS = 14;
const SEEN = 254;
const NONE = 255;

function crc16(bytes) {
  let c = 0xffff;
  for (const b of bytes) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c;
}

const at = (list, id) => list.findIndex((x) => x.id === id);
const bits = (list, ids) => ids.reduce((n, id) => (at(list, id) < 0 ? n : n | (1 << at(list, id))), 0);
const unbits = (list, n) => list.filter((_, i) => n & (1 << i)).map((x) => x.id);

/** Bytes as one big number in base 36. The leading 1 keeps zero bytes at the front. */
function toLetters(bytes) {
  let n = 1n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n.toString(36).toUpperCase();
}

function fromLetters(text) {
  let n = 0n;
  for (const c of text) n = n * 36n + BigInt(parseInt(c, 36));
  const bytes = [];
  while (n > 1n) {
    bytes.unshift(Number(n & 255n));
    n >>= 8n;
  }
  if (n !== 1n) throw new Error('format');
  return bytes;
}

export function pack(record) {
  const days = record.days.slice(-MAX_DAYS);
  if (!days.length) throw new Error('empty');
  const start = addDays(record.start, record.days.length - days.length);
  const since = diffDays(EPOCH, start);
  const out = [(since >> 8) & 255, since & 255, ((days.length - 1) << 4) | Math.min(14, record.nights)];
  for (const d of days) {
    const parts = d.parts.reduce((n, id) => (at(PARTS, id) < 0 ? n : n | (1 << at(PARTS, id))), 0);
    out.push(d.sleep !== null ? Math.min(143, Math.round(d.sleep / 10)) : d.seen ? SEEN : NONE, parts >> 8, parts & 255);
  }
  const t = record.tell;
  out.push(t ? (at(SINCE, t.since) << 4) | at(SO, t.so) : NONE, t ? (at(GROUPS, t.group) << 4) | at(FEELS, t.feel) : NONE);
  out.push(bits(ASKS, record.asks), bits(TESTS, record.tests));
  let tail = 0n;
  for (const g of GROUPS) tail = (tail << 3n) | BigInt(at(FEELS, record.feels[g.id]) + 1);
  tail = (tail << 2n) | BigInt(at(RESULTS, record.result) + 1);
  tail = (tail << 5n) | (record.sample ? 1n : 0n); // 33 + 2 + 5 bits make five bytes
  for (let i = 4; i >= 0; i--) out.push(Number((tail >> BigInt(i * 8)) & 255n));
  const sum = crc16(out);
  return HEAD + toLetters([...out, sum >> 8, sum & 255]);
}

export const looksLikeRecord = (text) => /^KA\d[0-9A-Z]+$/.test(clean(text));
const clean = (text) => String(text || '').normalize('NFKC').replace(/\s+/g, '').toUpperCase();

/** Throws 'format' when it is not a record, 'version' when it was made by a newer app. */
export function unpack(source) {
  const text = clean(source);
  if (!looksLikeRecord(text)) throw new Error('format');
  if (!text.startsWith(HEAD)) throw new Error('version');
  const bytes = fromLetters(text.slice(HEAD.length));
  const sum = bytes.splice(-2);
  if (sum.length < 2 || crc16(bytes) !== ((sum[0] << 8) | sum[1])) throw new Error('format');
  const n = (bytes[2] >> 4) + 1;
  if (n > MAX_DAYS || bytes.length < 3 + n * 3 + 9) throw new Error('format');
  const start = addDays(EPOCH, (bytes[0] << 8) | bytes[1]);
  if (!isKey(start)) throw new Error('format');
  const days = [];
  for (let i = 0; i < n; i++) {
    const [s, hi, lo] = bytes.slice(3 + i * 3, 6 + i * 3);
    const parts = PARTS.filter((_, k) => ((hi << 8) | lo) & (1 << k)).map((p) => p.id);
    days.push({ sleep: s < 144 ? s * 10 : null, parts, seen: s !== NONE || parts.length > 0 });
  }
  const r = bytes.slice(3 + n * 3);
  const pick = (list, i) => (list[i] ? list[i].id : null);
  const tell = { since: pick(SINCE, r[0] >> 4), group: pick(GROUPS, r[1] >> 4), feel: pick(FEELS, r[1] & 15), so: pick(SO, r[0] & 15) };
  let tail = r.slice(4, 9).reduce((a, b) => (a << 8n) | BigInt(b), 0n);
  const sample = (tail & 1n) === 1n;
  tail >>= 5n;
  const result = pick(RESULTS, Number(tail & 3n) - 1);
  tail >>= 2n;
  const feels = {};
  for (const g of [...GROUPS].reverse()) {
    const f = pick(FEELS, Number(tail & 7n) - 1);
    if (f) feels[g.id] = f;
    tail >>= 3n;
  }
  return {
    start,
    days,
    nights: bytes[2] & 15,
    feels,
    tell: Object.values(tell).every(Boolean) ? tell : null,
    asks: unbits(ASKS, r[2]),
    tests: unbits(TESTS, r[3]),
    result,
    ...(sample ? { sample } : {}),
  };
}
