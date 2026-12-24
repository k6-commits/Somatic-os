import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, addMark, addVisit, emptyData, exportText, flipAsk, flipTest, load, normalize, parseImport,
  removeMark, save, setCalm, setFeel, setNext, setSaid, setSleep, setTell, setWish, seeWish, updateSettings,
} from '../../app/akari/js/store.js';
import { chartLines, commonFeel, compare, compareReady, finding, partDays, phrases, recordOf, second, sentence, strength, summary, untilVisit } from '../../app/akari/js/record.js';
import { looksLikeRecord, pack, unpack } from '../../app/akari/js/code.js';
import { ASKS, FEELS, GROUPS, PARTS, RESULTS, SINCE, SO, TESTS } from '../../app/akari/js/parts.js';
import { addDays, dayKey, hourWords, sleepClock, sleepWords, span } from '../../app/akari/js/dates.js';
import { sampleData } from '../../app/akari/js/sample.js';

const TODAY = '2026-12-23';
const at = (key, time) => new Date(`${key}T${time}:00`).toISOString();
const memoryStorage = (initial = {}) => {
  const m = new Map(Object.entries(initial));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), keys: () => [...m.keys()] };
};

test('a lamp lit at 2:40 belongs to the day before', () => {
  assert.equal(dayKey(new Date(2026, 11, 23, 2, 40)), '2026-12-22');
  assert.equal(dayKey(new Date(2026, 11, 23, 5, 0)), '2026-12-23');
  assert.equal(hourWords(new Date(2026, 11, 23, 3, 12)), '夜中の3時');
  assert.equal(hourWords(new Date(2026, 11, 23, 0, 5)), '夜中の12時');
  assert.equal(hourWords(new Date(2026, 11, 23, 23, 5)), '夜の11時');
});

test('words for sleep and dates', () => {
  assert.equal(sleepWords(326), '5時間26分');
  assert.equal(sleepWords(300), '5時間');
  assert.equal(sleepWords(40), '40分');
  assert.equal(sleepClock(270), '4:30');
  assert.equal(span('2026-12-10', '2026-12-23'), '12月10日から23日まで');
  assert.equal(span('2026-12-25', '2027-01-07'), '12月25日から1月7日まで');
});

test('marks are added, worded and taken back without touching the data given', () => {
  const a = emptyData();
  const before = JSON.stringify(a);
  const t = at(TODAY, '09:00');
  const b = addMark(a, TODAY, 'chest', t);
  assert.equal(JSON.stringify(a), before);
  assert.deepEqual(b.days[TODAY].marks, [{ part: 'chest', feel: null, at: t }]);
  const c = setFeel(b, TODAY, 'chest', t, 'kuru');
  assert.equal(c.days[TODAY].marks[0].feel, 'kuru');
  assert.equal(setFeel(c, TODAY, 'chest', t, 'nonsense').days[TODAY].marks[0].feel, null);
  assert.equal(addMark(c, TODAY, 'nowhere', t), c, 'an unknown part changes nothing');
  assert.deepEqual(removeMark(c, TODAY, 'chest', t).days, {}, 'an empty day leaves no trace');
});

test('"nothing hurts" and a lamp cannot both be true', () => {
  const t = at(TODAY, '09:00');
  const calm = setCalm(emptyData(), TODAY, t);
  assert.equal(calm.days[TODAY].calm, t);
  const lit = addMark(calm, TODAY, 'waist', t);
  assert.equal(lit.days[TODAY].calm, null);
  assert.equal(setCalm(lit, TODAY, t).days[TODAY].calm, null);
});

test('sleep is kept in tens of minutes, and nonsense is dropped', () => {
  assert.equal(setSleep(emptyData(), TODAY, 327).days[TODAY].sleep, 330);
  assert.deepEqual(setSleep(emptyData(), TODAY, 5000).days, {});
  assert.deepEqual(setSleep(setSleep(emptyData(), TODAY, 300), TODAY, null).days, {});
});

test('saving, loading, and a file that cannot be read', () => {
  const s = memoryStorage();
  const d = setSleep(addMark(emptyData(), TODAY, 'chest', at(TODAY, '09:00'), 'omoi'), TODAY, 300);
  assert.ok(save(d, s));
  assert.deepEqual(load(s).data, d);
  const broken = memoryStorage({ [STORAGE_KEY]: '{oops' });
  assert.equal(load(broken).error, 'broken');
  assert.ok(broken.keys().some((k) => k.startsWith(`${STORAGE_KEY}:broken:`)), 'the unreadable copy is kept aside');
  assert.equal(load({ getItem() { throw new Error('blocked'); } }).error, 'unavailable');
  assert.equal(save(d, { setItem() { throw new Error('full'); } }), false);
});

test('odd data is repaired, not trusted', () => {
  const d = normalize({
    settings: { name: 'あ'.repeat(90), age: 'x', trusted: 'no' },
    days: { 'not-a-day': {}, '2026-02-31': {}, [TODAY]: { sleep: 'long', calm: at(TODAY, '08:00'), marks: [{ part: 'tail' }, { part: 'chest', feel: 'odd', at: 'never' }] } },
    tell: { since: 'w2', group: 'tail', asks: ['sleep', 'gold'], result: 'clear' },
    visits: [{ key: TODAY }, { key: TODAY }, { key: 'x' }],
    next: 'soon',
  });
  assert.equal(d.settings.name.length, 20);
  assert.equal(d.settings.age, '');
  assert.deepEqual(Object.keys(d.days), [TODAY]);
  assert.deepEqual(d.days[TODAY], { sleep: null, calm: null, marks: [{ part: 'chest', feel: null, at: null }], wish: null });
  assert.deepEqual(d.tell, { since: 'w2', group: null, feel: null, so: null, asks: ['sleep'], tests: [], result: 'clear' });
  assert.deepEqual(d.visits, [{ key: TODAY, said: '' }]);
  assert.equal(d.next, null);
});

test('a file written out reads back the same, and other files are refused', () => {
  const d = updateSettings(sampleData(TODAY), { name: 'さとみ' });
  assert.deepEqual(parseImport(exportText(d, at(TODAY, '09:00'))), d);
  assert.throws(() => parseImport('{"app":"somatic-os","data":{"v":1,"days":{}}}'));
  assert.throws(() => parseImport('hello'));
});

test('the sample gives the fourteen days of the design', () => {
  const r = recordOf(sampleData(TODAY), TODAY);
  const s = summary(r);
  assert.equal(s.span, '12月10日から23日まで');
  assert.equal(s.n, 14);
  assert.equal(s.sleep.avg, 326);
  assert.deepEqual(s.groups.map((g) => [g.name, g.n]), [['胸', 8], ['腰', 6], ['頭', 3], ['首', 3], ['肩', 2], ['お腹', 2], ['のど', 1]]);
  assert.equal(sentence(r.tell), '2週間前から、胸が苦しくて、ねむれません。');
  assert.equal(second(r), '腰も重いです。検査では「異常なし」でした。でも、つらいままです。');
  const f = finding(r, 'chest');
  assert.equal(f.kind, 'short');
  assert.equal(f.line, '胸がつらかった8日は、どれも、前の晩の睡眠が5時間まで。');
  assert.equal(finding(r, 'throat').kind, 'wait', 'one day is never enough to say why');
  assert.equal(finding(r, 'hip').kind, 'none');
});

test('the sentence never says more than the record shows', () => {
  const lit = (ago, feel = null) => addMark(emptyData(), addDays(TODAY, -ago), 'chest', at(addDays(TODAY, -ago), '10:00'), feel);
  const said = (d) => sentence(recordOf(setCalm(d, TODAY, at(TODAY, '11:00')), TODAY).tell);
  assert.equal(said(lit(0)), 'きょうから、胸が変な感じで、つらいです。');
  assert.equal(sentence(recordOf(lit(1), TODAY).tell), 'きのうから、胸が変な感じで、つらいです。', 'also while today is still empty');
  assert.equal(said(lit(1)), 'きのうから、胸が変な感じで、つらいです。', 'no word was chosen, so none is claimed');
  assert.equal(said(lit(3, 'kuru')), '3日前から、胸が苦しくて、つらいです。');
  assert.equal(said(lit(7, 'kuru')), '1週間前から、胸が苦しくて、つらいです。');
  assert.equal(said(lit(13, 'kuru')), '2週間前から、胸が苦しくて、つらいです。');
  const nights = (n) => Array.from({ length: n }).reduce((d, _, i) => setSleep(d, addDays(TODAY, -i), 300), lit(3, 'kuru'));
  assert.equal(said(nights(2)), '3日前から、胸が苦しくて、つらいです。', 'two short nights are not yet "I cannot sleep"');
  assert.equal(said(nights(3)), '3日前から、胸が苦しくて、ねむれません。');
  assert.equal(said(setTell(nights(3), { since: 'y1', group: 'waist', feel: 'ita', so: 'work' })), '1年前から、腰が痛くて、仕事に行けません。', 'the person\'s own choice always wins');
  assert.deepEqual(phrases(recordOf(sampleData(TODAY), TODAY).tell), ['2週間前から、', '胸が苦しくて、', 'ねむれません。']);
  assert.deepEqual([phrases(null), sentence(null)], [[], '']);
});

test('the next visit is counted in days until it is over', () => {
  const d = setNext(emptyData(), '2026-12-24T10:30');
  assert.deepEqual(['2026-12-20', '2026-12-23', '2026-12-24', '2026-12-25'].map((k) => untilVisit(d, k)), [4, 1, 0, null]);
  assert.equal(untilVisit(addVisit(d, '2026-12-24'), '2026-12-24'), null, 'done for today');
  assert.equal(untilVisit(emptyData(), TODAY), null);
});

test('the comparison is offered for two weeks, from the fourteenth day after a visit', () => {
  const d = addVisit(emptyData(), '2026-12-10');
  assert.deepEqual(['2026-12-22', '2026-12-23', '2027-01-05', '2027-01-06'].map((k) => compareReady(d, k)), [false, true, true, false]);
  assert.equal(compareReady(emptyData(), TODAY), false);
});

test('today is left out until something is recorded, and earlier days are not invented', () => {
  let d = setSleep(emptyData(), '2026-12-21', 300);
  d = addMark(d, '2026-12-22', 'chest', at('2026-12-22', '10:00'));
  const r = recordOf(d, TODAY);
  assert.equal(r.start, '2026-12-21');
  assert.equal(r.days.length, 2);
  assert.equal(recordOf(setCalm(d, TODAY, at(TODAY, '08:00')), TODAY).days.length, 3);
  assert.equal(recordOf(emptyData(), TODAY).days.length, 0);
  assert.equal(recordOf(emptyData(), TODAY).tell, null);
});

test('a finding needs three nights on each side and a real difference', () => {
  const build = (nights, lit) => {
    let d = emptyData();
    nights.forEach((m, i) => {
      const key = addDays('2026-12-10', i);
      d = setSleep(d, key, m);
      if (lit.includes(i)) d = addMark(d, key, 'chest', at(key, '10:00'));
    });
    return finding(recordOf(d, addDays('2026-12-10', nights.length - 1)), 'chest');
  };
  assert.equal(build([300, 300, 420, 420, 420], [0, 1]).kind, 'wait');
  assert.equal(build([300, 300, 300, 420, 420, 420], [0, 1, 2]).kind, 'short');
  assert.equal(build([300, 300, 430, 420, 420, 420], [0, 1, 2]).kind, 'less');
  assert.equal(build([400, 400, 400, 420, 420, 420], [0, 1, 2]).kind, 'even');
  assert.equal(build([500, 500, 500, 420, 420, 420], [0, 1, 2]).kind, 'more');
  assert.equal(build([420, 420, 420, 540, 540, 540], [0, 1, 2]).kind, 'less', 'seven hours is not called sleepless');
});

test('the most frequent feeling wins, the later one on a tie', () => {
  assert.equal(commonFeel([{ feel: 'omoi' }, { feel: 'ita' }, { feel: null }]), 'ita');
  assert.equal(commonFeel([{ feel: 'omoi' }, { feel: 'omoi' }, { feel: 'ita' }]), 'omoi');
  assert.equal(commonFeel([{ feel: null }]), null);
});

test('strength on the figure grows with the days and is even for short records', () => {
  assert.equal(strength(0, 14), 0);
  assert.equal(strength(8, 14), 0.96);
  assert.ok(strength(1, 14) < strength(2, 14) && strength(2, 14) < strength(6, 14));
  assert.equal(strength(3, 3), 0.96);
  assert.deepEqual(partDays(recordOf(sampleData(TODAY), TODAY)).chest, 8);
});

test('the clinic chart text keeps to the person\'s words', () => {
  const lines = chartLines(recordOf(sampleData(TODAY), TODAY));
  assert.equal(lines[0], '【本人の記録】12月10日から23日まで（14日間）');
  assert.equal(lines[1], '訴え：2週間前から、胸が苦しくて、ねむれません。腰も重いです。');
  assert.match(lines[2], /^つらかった日：胸8日、腰6日、頭3日、首3日、肩2日（左2・右2）、お腹2日、のど1日$/);
  assert.ok(lines.some((l) => l === '睡眠：平均5時間26分（14日ぶん）。胸がつらかった8日は、どれも、前の晩の睡眠が5時間まで'));
  assert.ok(!lines.join('').match(/うつ|不安障害|不眠症|診断/));
});

test('before and after a visit are compared only when both sides have fourteen days', () => {
  let d = sampleData(TODAY);
  d = addVisit(d, '2026-12-24');
  const early = compare(d, '2026-12-24', '2026-12-30');
  assert.equal(early.ready, false);
  assert.equal(early.left, 7);
  assert.equal(early.group, 'chest');
  assert.equal(early.before.n, 8);
  const later = compare(d, '2026-12-24', '2027-01-06');
  assert.equal(later.ready, true);
  assert.equal(later.after.n, 0);
  assert.equal(setSaid(d, '2026-12-24', '先に電話を').visits[0].said, '先に電話を');
});

test('a wish for the family is kept for its day', () => {
  let d = setWish(emptyData(), TODAY, 'hand', at(TODAY, '06:40'));
  d = seeWish(d, TODAY, at(TODAY, '06:50'));
  assert.deepEqual(d.days[TODAY].wish, { id: 'hand', at: at(TODAY, '06:40'), seen: at(TODAY, '06:50') });
});

test('fourteen days fit in 90 letters and read back the same', () => {
  const r = recordOf(sampleData(TODAY), TODAY);
  const code = pack(r);
  assert.ok(code.length <= 90, `${code.length} letters`);
  assert.match(code, /^[0-9A-Z]+$/, 'letters and digits only, so any barcode reader can type it');
  assert.deepEqual(unpack(code), r);
  assert.deepEqual(unpack(` ${code.toLowerCase()}\n`), r, 'a reader may type small letters');
  assert.ok(looksLikeRecord(code));
  assert.deepEqual(unpack(pack({ ...r, sample: true })), { ...r, sample: true }, 'a made-up record says so wherever it goes');
});

test('any record survives the trip', () => {
  let seed = 7;
  const rnd = (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  const one = (list) => list[rnd(list.length)].id;
  const some = (list) => list.filter(() => rnd(2)).map((x) => x.id);
  for (let i = 0; i < 400; i++) {
    const n = 1 + rnd(14);
    const days = Array.from({ length: n }, () => {
      const parts = rnd(3) ? PARTS.filter(() => rnd(5) === 0).map((p) => p.id) : [];
      const sleep = rnd(4) ? rnd(85) * 10 : null;
      return { sleep, parts, seen: sleep !== null || parts.length > 0 || rnd(2) === 1 };
    });
    const feels = {};
    for (const g of GROUPS) if (rnd(3) === 0) feels[g.id] = one(FEELS);
    const r = {
      start: addDays('2020-01-01', rnd(20000)), days, nights: rnd(n + 1), feels,
      tell: rnd(5) ? { since: one(SINCE), group: one(GROUPS), feel: one(FEELS), so: one(SO) } : null,
      asks: some(ASKS), tests: some(TESTS), result: rnd(4) ? one(RESULTS) : null,
    };
    const code = pack(r);
    assert.ok(code.length <= 90);
    assert.deepEqual(unpack(code), r);
  }
});

test('a damaged, foreign or newer code is refused', () => {
  const code = pack(recordOf(sampleData(TODAY), TODAY));
  const bad = code.slice(0, 20) + (code[20] === 'A' ? 'B' : 'A') + code.slice(21);
  assert.throws(() => unpack(bad), /format/);
  assert.throws(() => unpack('https://example.com/'), /format/);
  assert.throws(() => unpack(''), /format/);
  assert.throws(() => unpack(code.slice(0, 40)), /format/);
  assert.throws(() => unpack(`KA2${code.slice(3)}`), /version/);
  assert.throws(() => pack(recordOf(emptyData(), TODAY)), /empty/);
});

test('choices can be taken back', () => {
  let d = flipAsk(emptyData(), 'pill');
  d = flipAsk(d, 'sleep');
  assert.deepEqual(d.tell.asks, ['sleep', 'pill']);
  assert.deepEqual(flipAsk(d, 'pill').tell.asks, ['sleep']);
  assert.deepEqual(flipTest(d, 'ecg').tell.tests, ['ecg']);
  assert.equal(setTell(d, { result: 'clear' }).tell.result, 'clear');
});
