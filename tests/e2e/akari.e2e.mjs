// End-to-end check of からだのあかり (app/akari) and its page for the clinic, in a real browser.
// usage: node tests/e2e/akari.e2e.mjs [baseUrl] [folder for pictures]   (needs Playwright: npm i -D playwright)
// Serve the app first, e.g.  python3 -m http.server 8790 --directory app
// ONLY=night,doctor runs just the flows whose names contain one of these words.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.TZ = 'Asia/Tokyo'; // the seeds below use the same clock as the browser
const { sampleData } = await import('../../app/akari/js/sample.js');
const { addDays, dayKey } = await import('../../app/akari/js/dates.js');
const { pack } = await import('../../app/akari/js/code.js');
const { recordOf } = await import('../../app/akari/js/record.js');
const store = await import('../../app/akari/js/store.js');
// Loaded through require so a globally installed Playwright is found too.
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = (process.argv[2] || 'http://127.0.0.1:8790').replace(/\/$/, '');
const SHOTS = process.argv[3] || null;
const KEY = store.STORAGE_KEY;
const NOON = '2026-12-23T13:12:00+09:00';
const NIGHT = '2026-12-24T03:10:00+09:00';
const TODAY = '2026-12-23';
const SENTENCE = '2週間前から、胸が苦しくて、ねむれません。';
const PHONE = { width: 390, height: 844 };
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: String(detail) });
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);

const flows = [];
const flow = (name, fn) => flows.push({ name, fn });
const troubles = [];

/** A page of its own: own storage, own clock. Everything that goes wrong in it is collected. */
async function open(browser, { path = '/akari/', time = NOON, data = null, size = PHONE, init = null, workers = false, ...more } = {}) {
  const context = await browser.newContext({
    viewport: size, timezoneId: 'Asia/Tokyo', locale: 'ja-JP', hasTouch: true, isMobile: size.width < 700 || size.height < 500,
    serviceWorkers: workers ? 'allow' : 'block', acceptDownloads: true, ...more,
  });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Service Worker registration blocked/.test(m.text()) && troubles.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => troubles.push(`uncaught: ${(e.stack || e.message).split('\n').slice(0, 3).join(' ')}`));
  page.on('request', (r) => !/^(blob|data):/.test(r.url()) && !r.url().startsWith(`${BASE}/`) && troubles.push(`outside request: ${r.url()}`));
  await page.clock.install({ time: new Date(time) });
  if (init) await context.addInitScript(init);
  if (data) {
    await context.addInitScript(([k, d]) => {
      if (sessionStorage.getItem('seeded')) return;
      localStorage.setItem(k, JSON.stringify(d));
      sessionStorage.setItem('seeded', '1');
    }, [KEY, data]);
  }
  await page.goto(`${BASE}${path}`);
  await page.waitForSelector('#app h1');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

const h1 = async (page) => (await page.locator('#app h1').first().innerText()).replace(/\s+/g, '');
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const pass = (page, ms) => page.clock.runFor(ms);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const go = async (page, name) => {
  await page.locator('.nav button', { hasText: name }).click();
  await pass(page, 100);
};
const shot = (page, name) => (SHOTS ? page.screenshot({ path: join(SHOTS, `${name}.png`) }) : null);
const until = async (fn, ms = 6000) => {
  const end = Date.now() + ms;
  for (;;) {
    const got = await fn();
    if (got || Date.now() > end) return got;
    await new Promise((r) => setTimeout(r, 50));
  }
};
/** Where a part of the lantern is on the screen. Boxes are in picture units (390 × 844). */
async function spot(page, part) {
  const { PART } = await import('../../app/akari/js/parts.js');
  const [x, y, w, h] = PART[part].box;
  const pic = await page.locator('.pic.parts').boundingBox();
  return { x: pic.x + ((x + w / 2) / 390) * pic.width, y: pic.y + ((y + h / 2) / 844) * pic.height };
}
const touch = async (page, part) => {
  const { x, y } = await spot(page, part);
  await page.touchscreen.tap(x, y);
  await pass(page, 50);
};
/** A finger that moves, as the phone sees it (so that scrolling could get in the way). */
async function drag(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [from]);
  for (let i = 1; i <= 8; i++) await send('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }]);
  await send('touchEnd', []);
  await page.waitForTimeout(500); // right after a quick swipe the browser itself swallows a tap
}

/** Where the page for the doctor ends up, once it has finished turning. */
const turned = (page) => page.locator('.turning').evaluate(async (el) => {
  await new Promise((r) => { setTimeout(r, 0); });
  await Promise.all(el.getAnimations().map((a) => a.finished));
  const r = el.getBoundingClientRect();
  const m = new DOMMatrix(getComputedStyle(el).transform);
  return { upsideDown: m.a < 0 && m.d < 0, inside: r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
});

// ---------------------------------------------------------------- the lantern

flow('first use', async (browser) => {
  const page = await open(browser);
  same('the first screen says what it does', await h1(page), 'つらいところに、さわるだけ。');
  await shot(page, '01-start');
  await button(page, 'はじめる').click();
  same('one touch later, the lantern asks', await h1(page), 'どこが、つらい？');
  check('and says how', await page.getByText('さわると、そこに灯がともります。').isVisible());

  await touch(page, 'chest');
  same('touching the chest lights it', await h1(page), '胸は、どんな感じ？');
  await touch(page, 'belly');
  same('before a word, the light follows the finger', [await h1(page), (await saved(page)).days[TODAY].marks.map((m) => m.part)], ['お腹は、どんな感じ？', ['belly']]);
  await button(page, 'とりけす').click();
  same('and can be taken back', [await h1(page), (await saved(page)).days], ['どこが、つらい？', {}]);

  await touch(page, 'chest');
  await button(page, '苦しい').click();
  same('one word is enough', [await h1(page), (await saved(page)).days[TODAY].marks.map((m) => [m.part, m.feel])], ['胸が、苦しい。', [['chest', 'kuru']]]);
  await shot(page, '02-told');

  await button(page, 'そこに、手をあてる').click();
  same('a hand on it', await h1(page), '胸に、手をあてる。');
  await button(page, '人と話す').click();
  await button(page, 'もどる').click();
  same('someone to talk to, and back again without losing the place', await h1(page), '胸に、手をあてる。');
  const press = await page.locator('.press').boundingBox();
  await page.mouse.move(press.x + press.width / 2, press.y + press.height / 2);
  const said = [];
  for (let i = 0; i < 3; i++) {
    await page.mouse.down();
    await pass(page, 1500);
    said.push(await h1(page));
    await page.mouse.up();
    await pass(page, 400);
    said.push(await h1(page));
  }
  same('breathing in while pressing, out after', said, ['すって。', 'はいて。', 'すって。', 'はいて。', 'すって。', 'はいて。']);
  await pass(page, 2700);
  same('after three breaths the whole body carries it', await h1(page), '体ぜんぶで、持てた。');
  await shot(page, '03-hand');
  await button(page, 'これでいい').click();
  same('back to the lantern', await h1(page), 'どこが、つらい？');
  check('which remembers today', await page.getByText('ゆうべのねむりを、のこす').isVisible());
});

flow('turning round', async (browser) => {
  const page = await open(browser, { data: store.updateSettings(store.emptyData(), { startedAt: NOON }) });
  const mid = await spot(page, 'chest');
  await drag(page, { x: mid.x - 110, y: mid.y }, { x: mid.x + 130, y: mid.y + 12 });
  await pass(page, 1500);
  same('a finger drawn across turns it round', await h1(page), 'うしろは、どこ？');
  await touch(page, 'waist');
  same('and the back can be touched', await h1(page), '腰は、どんな感じ？');
  await button(page, '重い').click();
  await button(page, 'これでいい').click();
  await button(page, 'まえ').click();
  await pass(page, 1500);
  same('the button turns it back', await h1(page), 'どこが、つらい？');
  await drag(page, { x: mid.x, y: mid.y - 60 }, { x: mid.x + 6, y: mid.y + 90 });
  await pass(page, 800);
  same('a finger drawn downwards does nothing', [await h1(page), (await saved(page)).days[TODAY].marks.length], ['どこが、つらい？', 1]);
});

flow('a good day', async (browser) => {
  const page = await open(browser, { data: store.updateSettings(store.emptyData(), { startedAt: NOON }) });
  await touch(page, 'chest');
  await button(page, 'とりけす').click();
  const calm = store.setSleep(store.updateSettings(store.emptyData(), { startedAt: NOON }), addDays(TODAY, -1), 400);
  const again = await open(browser, { data: calm });
  await button(again, 'きょうは、どこも平気').click();
  same('"nothing hurts" is a record too', [await h1(again), Boolean((await saved(again)).days[TODAY].calm)], ['きょうは、平気。', true]);
  await touch(again, 'head');
  await button(again, '痛い').click();
  same('a light takes it back', [(await saved(again)).days[TODAY].calm, (await saved(again)).days[TODAY].marks.length], [null, 1]);
});

flow('keys only', async (browser) => {
  const page = await open(browser, { data: store.updateSettings(store.emptyData(), { startedAt: NOON }), size: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  await page.getByRole('button', { name: '胸', exact: true }).focus();
  await page.keyboard.press('Enter');
  same('a part can be lit with the keyboard', await h1(page), '胸は、どんな感じ？');
  await button(page, '痛い').focus();
  await page.keyboard.press('Enter');
  await button(page, 'そこに、手をあてる').press('Enter');
  await pass(page, 100);
  await page.locator('.press').focus();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('Space');
    await pass(page, 1400);
    await page.keyboard.up('Space');
    await pass(page, 200);
  }
  await pass(page, 2700);
  same('and held with the space key', await h1(page), '体ぜんぶで、持てた。');
});

// ---------------------------------------------------------------- sleep and the fourteen days

flow('sleep', async (browser) => {
  const page = await open(browser, { data: store.updateSettings(store.emptyData(), { startedAt: NOON }) });
  await go(page, 'ねむり');
  same('it asks first', await h1(page), 'どれくらい、ねむれた？');
  await page.getByLabel('30分、へらす').click();
  same('half an hour at a time', await h1(page), '5時間30分くらい。');
  const box = await page.locator('.pic').first().boundingBox();
  const at = (min) => box.y + ((595 - (min / 600) * 315) / 844) * box.height;
  await page.mouse.move(box.x + box.width / 2, at(330));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, at(420), { steps: 4 });
  await page.mouse.up();
  same('or by drawing the light up', await h1(page), '7時間くらい。');
  await page.getByRole('slider').press('ArrowDown');
  same('or with the keyboard', await h1(page), '6時間30分くらい。');
  await shot(page, '04-sleep');
  await button(page, 'これでいい').click();
  same('it is kept', (await saved(page)).days[TODAY].sleep, 390);
  await go(page, 'ねむり');
  await button(page, 'わからない').click();
  same('"I do not know" is allowed', (await saved(page)).days[TODAY], undefined);
});

flow('fourteen days', async (browser) => {
  const page = await open(browser, { data: sampleData(TODAY) });
  await go(page, '14日');
  same('what the days have in common', await h1(page), '胸がともるのは、ねむれなかった日。');
  same('fourteen lanterns', await page.locator('.lanterns .day').count(), 14);
  same('eight of them lit', await page.locator('.lanterns .day.on').count(), 8);
  await shot(page, '05-fourteen');
  await page.locator('.chip', { hasText: '頭' }).click();
  same('another part has its own days', await page.locator('.lanterns .day.on').count(), 3);
  await page.locator('.lanterns .day').nth(2).click();
  same('a day up close', await h1(page), '12月12日（土）');
  check('"nothing hurt" is said', await page.getByText('のこしました').isVisible());
  await button(page, 'この日に、灯す').click();
  same('a light can be added later', await h1(page), '12月12日は、どこ？');
  await touch(page, 'throat');
  await button(page, '苦しい').click();
  await button(page, 'これでいい').click();
  same('and it goes back to that day', await h1(page), '12月12日（土）');
  same('without a time', (await saved(page)).days['2026-12-12'].marks, [{ part: 'throat', feel: 'kuru', at: null }]);
  await page.locator('.row', { hasText: 'のど' }).click();
  await button(page, '重い').click();
  same('the word can be changed', (await saved(page)).days['2026-12-12'].marks[0].feel, 'omoi');
  await page.locator('.row', { hasText: 'のど' }).click();
  await button(page, 'この灯を、消す').click();
  same('and the light put out', (await saved(page)).days['2026-12-12'].marks, []);
  await page.locator('.row', { hasText: '前の晩のねむり' }).click();
  await page.getByLabel('30分、ふやす').click();
  await button(page, 'これでいい').click();
  same('sleep of a past day', (await saved(page)).days['2026-12-12'].sleep, 450);
  await page.goBack();
  same('the back gesture stays in the app', await h1(page), '頭は、3日。ねむりとは、別のよう。');
});

// ---------------------------------------------------------------- telling the doctor

flow('the sentence', async (browser) => {
  const voice = () => {
    window.said = [];
    window.SpeechSynthesisUtterance = function Utterance(text) { this.text = text; };
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u) { window.said.push(u); } } });
  };
  const page = await open(browser, { data: sampleData(TODAY), init: voice });
  await go(page, '先生へ');
  const words = async () => (await page.locator('.sentence').innerText()).replace(/\s+/g, '');
  same('the sentence is ready', await words(), SENTENCE);
  await button(page, 'かわりに言う').click();
  same('the phone says it', await page.evaluate(() => [window.said[0].text, window.said[0].lang]), [`${SENTENCE}ねむれるように、なりたいです。`, 'ja-JP']);
  check('and waits until it is done', await button(page, '話しています').isDisabled());
  await page.evaluate(() => window.said[0].onend());
  check('then it can be said again', await button(page, 'かわりに言う').isEnabled());
  await page.locator('.word').nth(0).click();
  await button(page, '半年前').click();
  await page.locator('.word').nth(1).click();
  await button(page, '腰').click();
  same('another place brings its own word from the record', await words(), '半年前から、腰が重くて、ねむれません。');
  await page.locator('.word').nth(2).click();
  await button(page, '痛くて').click();
  await page.locator('.word').nth(3).click();
  await button(page, '仕事に行けません').click();
  same('every word can be changed by touch', await words(), '半年前から、腰が痛くて、仕事に行けません。');
  await button(page, '薬のことを、相談したい').click();
  await button(page, '超音波').click();
  same('the wishes and tests are kept', [(await saved(page)).tell.asks, (await saved(page)).tell.tests], [['sleep', 'pill'], ['blood', 'ecg', 'xray', 'echo']]);
  await shot(page, '06-tell');

  const empty = await open(browser, { data: store.updateSettings(store.emptyData(), { startedAt: NOON }), init: voice });
  await go(empty, '先生へ');
  check('without a record nothing is put into anyone\'s mouth', (await button(empty, '先生に見せる').isDisabled()) && (await empty.locator('.sentence').innerText()).includes('どこ'));
  await button(empty, 'のど').click();
  check('until a place is chosen', await button(empty, '先生に見せる').isEnabled());
});

flow('the day before a visit', async (browser) => {
  const page = await open(browser, { data: store.setNext(sampleData(TODAY), '2026-12-24T10:30') });
  await button(page, 'あした、病院。言葉を、用意する').click();
  check('the words are offered in time', await page.getByText('あした、病院。', { exact: true }).isVisible());
  const other = await open(browser, { data: store.setNext(sampleData(TODAY), '2026-12-30T10:30') });
  check('and not too early', (await other.getByText('きょうは、胸。').isVisible()) && !(await other.getByText('病院').count()));
  await go(other, '先生へ');
  check('no visit is made up', !(await other.getByText('病院').count()));
});

flow('the page to show', async (browser) => {
  const page = await open(browser, { data: sampleData(TODAY) });
  await go(page, '先生へ');
  await button(page, '先生に見せる').click();
  same('first the request', await h1(page), 'うまく話せないので、これを見てください。');
  same('the sentence', await page.locator('.say').innerText(), SENTENCE);
  check('the counts', (await page.locator('.tally').first().innerText()).replace(/\s/g, '').startsWith('胸8日腰6日'));
  await shot(page, '07-show');
  await button(page, '先生に向ける').click();
  same('turned round, all of it is on the screen', await turned(page), { upsideDown: true, inside: true });
  await shot(page, '08-turned');
  await button(page, 'もどす').click();
  await button(page, '診察が、おわった').click();
  same('afterwards', [await h1(page), (await saved(page)).visits.map((v) => v.key)], ['おつかれさまでした。', [TODAY]]);
});

flow('the page to hand over', async (browser) => {
  const page = await open(browser, { data: sampleData(TODAY), init: () => { window.printed = 0; window.print = () => { window.printed += 1; }; } });
  await go(page, '先生へ');
  await button(page, '先生に見せる').click();
  await button(page, '紙').click();
  await page.waitForSelector('.print-sheet');
  const size = await page.locator('.print-sheet').evaluate(async (im) => { await im.decode(); return [im.naturalWidth, im.naturalHeight]; });
  check('one page in the shape of A4', Math.abs(size[0] / size[1] - 210 / 297) < 0.002 && size[0] > 1500, size);
  await button(page, '印刷する').click();
  same('it prints', await page.evaluate(() => window.printed), 1);
  const paper = await page.pdf({ preferCSSPageSize: true });
  same('on a single sheet', (paper.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length, 1);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('保存する').click()]);
  same('and can be saved', file.suggestedFilename(), 'karada-no-akari-20261223.png');
  await shot(page, '09-paper');
});

/** Everything a code goes through: shown on one screen, photographed, and read on the other. */
flow('from phone to clinic and back', async (browser) => {
  const phone = await open(browser, { data: sampleData(TODAY) });
  await go(phone, '先生へ');
  await button(phone, '先生に見せる').click();
  await button(phone, 'QR').click();
  same('the code to read', await h1(phone), 'この14日を、読んでください。');
  await shot(phone, '10-code');
  const photo = await phone.locator('.square-code').screenshot();

  const clinic = await open(browser, { path: '/akari/sensei/', size: { width: 1366, height: 768 } });
  same('the clinic page waits', await h1(clinic), '患者さんの画面を、カメラに。');
  await clinic.getByText('カメラがないとき').click();
  await clinic.setInputFiles('input[type=file]', { name: 'phone.png', mimeType: 'image/png', buffer: photo });
  await clinic.waitForSelector('.record');
  same('the same sentence arrives', await h1(clinic), SENTENCE);
  same('with its fourteen days', [await clinic.locator('thead th').count(), await clinic.locator('.dot').count()], [14, 25]);
  check('all of it on one screen', await clinic.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  check('nothing about it is a sample', await clinic.getByText('30分さわらないと、自動で消えます。').isVisible());
  same('nothing is stored at the clinic', await clinic.evaluate(() => localStorage.length + sessionStorage.length), 0);
  await shot(clinic, '11-clinic');

  await button(clinic, 'ひとことを、返す').click();
  await button(clinic, '自分の言葉で、書く').click();
  await clinic.locator('textarea').fill('つぎは、朝いちばんに来てください。');
  const reply = await clinic.locator('.slip').screenshot();
  await shot(clinic, '12-reply');
  await clinic.keyboard.press('Escape');
  same('the panel closes with the keyboard', await clinic.locator('.panel').count(), 0);
  await button(clinic, '閉じて、消す').click();
  same('and the record is gone', [await h1(clinic), await clinic.locator('.record').count()], ['患者さんの画面を、カメラに。', 0]);

  await button(phone, '先生のひとことを、読む').click();
  await phone.setInputFiles('input[type=file]', { name: 'record.png', mimeType: 'image/png', buffer: photo });
  await until(() => phone.getByText('これは、先生のひとことではないようです。').isVisible());
  await phone.setInputFiles('input[type=file]', { name: 'reply.png', mimeType: 'image/png', buffer: reply });
  await phone.waitForSelector('.said');
  same('the doctor\'s word arrives', await phone.locator('.said').innerText(), 'つぎは、朝いちばんに来てください。');
  await button(phone, 'のこす').click();
  same('and is kept with the visit', [await h1(phone), (await saved(phone)).visits], ['おつかれさまでした。', [{ key: TODAY, said: 'つぎは、朝いちばんに来てください。' }]]);
});

flow('a clinic without a camera', async (browser) => {
  const code = pack(recordOf(sampleData(TODAY), TODAY));
  const page = await open(browser, { path: '/akari/sensei/', size: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], init: () => { window.printed = 0; window.print = () => { window.printed += 1; }; } });
  await page.keyboard.type(code.toLowerCase());
  await page.keyboard.press('Enter');
  same('a barcode reader types the code', await h1(page), SENTENCE);
  await button(page, 'カルテに写す').click();
  await until(() => page.getByRole('heading', { name: '写しました' }).isVisible());
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  check('the chart text is copied', copied.startsWith('【本人の記録】12月10日から23日まで（14日間）\n訴え：2週間前から、胸が苦しくて、ねむれません。') && copied.includes('睡眠：平均5時間26分'), copied);
  await page.keyboard.press('Escape');
  await button(page, '紙で出す').click();
  await until(() => page.evaluate(() => window.printed));
  same('the clinic can print', await page.evaluate(() => window.printed), 1);
  const paper = await page.pdf({ preferCSSPageSize: true });
  same('on a single sheet too', (paper.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length, 1);
  await pass(page, 31 * 60 * 1000);
  same('left alone, it forgets', await h1(page), '患者さんの画面を、カメラに。');

  await page.getByText('カメラがないとき').click();
  const field = page.getByRole('textbox');
  const say = async (text) => {
    await field.fill(text);
    await button(page, '読み取る').click();
    return page.locator('.note').innerText();
  };
  same('a damaged code is refused', await say(code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A')), '読み取れませんでした。もう一度、うつしてください。');
  same('a newer one is named', await say(code.replace('KA1', 'KA2')), '新しい版の記録です。この画面を、開きなおしてください。');
  same('something else, too', await say('4901234567894'), 'からだのあかりの記録では、ないようです。');
  same('and the doctor\'s own word', await say('先生から：おだいじに。'), 'これは、先生のひとことのQRコードです。');
  await field.fill(` ${code.slice(0, 40)}\n${code.slice(40)} `);
  await button(page, '読み取る').click();
  same('a pasted code with gaps is fine', await h1(page), SENTENCE);

  await button(page, '閉じて、消す').click();
  await button(page, '見本を、読み取る').click();
  check('the sample says so', await page.getByText('見本です。人物と記録は、架空です。').isVisible());
});

// ---------------------------------------------------------------- after the visit

flow('before and after', async (browser) => {
  // Fourteen days of the sample, a visit, and fourteen better days.
  let data = sampleData(TODAY);
  const visit = addDays(TODAY, 1);
  data = store.setSaid(store.addVisit(data, visit), visit, 'つぎも、この記録を見せてください。');
  for (let i = 0; i < 14; i++) {
    const key = addDays(visit, i);
    data = store.setSleep(data, key, i % 4 === 0 ? 310 : 400);
    if (i % 4 === 0) data = store.addMark(data, key, 'chest', `${key}T10:00:00+09:00`, 'omoi');
  }
  const page = await open(browser, { data, time: '2027-01-06T12:00:00+09:00' });
  await button(page, 'きょうは、どこも平気').click();
  await button(page, '診察の前と後を、くらべる').click();
  same('the change is said plainly', await h1(page), '胸のあかりが、へりました。');
  same('eight days, then four', (await page.locator('.num').allInnerTexts()).map((t) => t.replace(/\s/g, '')), ['8日', '4日']);
  check('without claiming why', await page.getByText('なにが効いたのかは、先生と話すこと。').isVisible());
  await shot(page, '13-after');
  await page.locator('input[type=datetime-local]').fill('2027-01-20T10:30');
  check('the next appointment', await page.getByText('1月20日（水） 10:30').isVisible());
  await button(page, '書きなおす').click();
  await page.locator('textarea').fill('よくねむれていますね。');
  await button(page, 'これでいい').first().click();
  same('all kept', [(await saved(page)).next, (await saved(page)).visits[0].said], ['2027-01-20T10:30', 'よくねむれていますね。']);
});

// ---------------------------------------------------------------- the lantern by the bed

flow('a night and a morning', async (browser) => {
  const page = await open(browser, { data: store.setSleep(store.updateSettings(store.emptyData(), { startedAt: NOON, name: 'さとみ' }), addDays(TODAY, -1), 400), time: NIGHT });
  await button(page, '枕元に、置いておく').click();
  same('a clock', await h1(page), '3:10');
  const at = async (x, y) => {
    // The room lies on its side while the phone stands upright.
    const r = await page.locator('.bed-scene').boundingBox();
    const u = r.height / 844;
    await page.touchscreen.tap(r.x + r.width - y * u, r.y + x * u);
    await pass(page, 100);
  };
  await at(612, 166);
  check('one touch in the dark is enough', await page.getByText('胸。のこしました。言葉は、朝でいい。').isVisible());
  same('it belongs to the night before', (await saved(page)).days[TODAY].marks.map((m) => [m.part, m.feel]), [['chest', null]]);
  await shot(page, '14-night');
  await button(page, '人と話す').click();
  check('someone to talk to is one touch away at night, too', await page.locator('a.line').first().isVisible());
  await button(page, 'もどる').click();
  check('and the light is still on afterwards', await page.getByText('胸。のこしました。言葉は、朝でいい。').isVisible());
  await pass(page, 41000);
  check('the room goes darker by itself', await page.locator('.bed.quiet').count());
  await page.clock.setSystemTime(new Date('2026-12-24T06:40:00+09:00'));
  await pass(page, 16000);
  same('it never grows light by itself', [await h1(page), await page.locator('.bed.sun').count()], ['6:40', 0]);
  await button(page, 'おきた').click();
  same('in the morning it asks about the night', await h1(page), '夜中の3時に、胸。');
  await button(page, '苦しい').click();
  same('then about today', await h1(page), 'きょう、してほしいことは？');
  await shot(page, '15-morning');
  await button(page, '背中に、手を').click();
  same('a note for the family', await h1(page), '背中に、手をあてて。');
  check('from the person', await page.getByText('さとみから、家族へ').isVisible());
  await button(page, 'わかった').click();
  same('and an answer', await h1(page), 'わかった、って。');
  await button(page, 'おわる').click();
  const days = (await saved(page)).days;
  same('all kept', [days[TODAY].marks[0].feel, days['2026-12-24'].wish.id, Boolean(days['2026-12-24'].wish.seen)], ['kuru', 'hand', true]);
});

flow('a light from the night, asked for in the morning', async (browser) => {
  const page = await open(browser, { data: store.addMark(store.updateSettings(store.emptyData(), { startedAt: NOON }), TODAY, 'chest', '2026-12-24T03:10:00+09:00'), time: '2026-12-24T07:30:00+09:00' });
  await button(page, '夜中の3時の胸に、言葉をつける').click();
  same('the night is named', await h1(page), '夜中の3時の、胸は？');
  await button(page, 'ざわざわ').click();
  same('the word goes to that night', (await saved(page)).days[TODAY].marks[0].feel, 'zawa');
});

// ---------------------------------------------------------------- the rest

flow('someone to talk to, and the settings', async (browser) => {
  const page = await open(browser, { data: sampleData(TODAY) });
  await button(page, '人と話す').click();
  same('two numbers, free at any hour', await page.locator('a.line').evaluateAll((l) => l.map((a) => a.getAttribute('href'))), ['tel:0120279338', 'tel:0120061338']);
  await shot(page, '16-call');
  await button(page, 'もどる').click();
  await go(page, 'そのほか');
  await page.getByLabel('名前').nth(1).fill('お母さん');
  await page.getByLabel('電話番号').fill('090-1234-5678');
  await page.getByLabel('年齢').fill('4a9');
  same('only numbers in the age', (await saved(page)).settings.age, '49');
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, '書き出す').click()]);
  const path = await file.path();
  same('the record can be written out', file.suggestedFilename(), 'karada-no-akari-20261223.json');
  await button(page, '記録を、ぜんぶ消す').click();
  await button(page, 'やめる').click();
  await button(page, '記録を、ぜんぶ消す').click();
  await button(page, 'ぜんぶ消す').click();
  same('and wiped', [await h1(page), Object.keys((await saved(page)).days).length], ['つらいところに、さわるだけ。', 0]);
  await button(page, 'はじめる').click();
  await go(page, 'そのほか');
  await page.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') });
  check('another file is refused', await until(() => page.getByText('このファイルは、読めませんでした。').isVisible()));
  await page.setInputFiles('input[type=file]', path);
  check('its own file is read', await until(() => page.getByText('読み込みました。').isVisible()));
  same('everything is back', [Object.keys((await saved(page)).days).length, (await saved(page)).settings.trusted], [14, { name: 'お母さん', tel: '090-1234-5678' }]);
  await button(page, '使っている文字と部品').click();
  check('the licences can be read', await until(async () => (await page.locator('.licence').count()) === 2 && (await page.locator('.licence').first().innerText()).includes('SIL OPEN FONT LICENSE')));
  await button(page, '人と話す').click();
  same('the person comes first', await page.locator('a.line').first().getAttribute('href'), 'tel:09012345678');
});

flow('the sample is never saved', async (browser) => {
  const page = await open(browser);
  await button(page, '見本を見る').click();
  check('it says that it is one', await page.getByText('見本です。のこりません。').isVisible());
  await touch(page, 'head');
  await button(page, '重い').click();
  await button(page, 'これでいい').click();
  await go(page, '14日');
  same('the sample shows what the record becomes', await h1(page), '胸がともるのは、ねむれなかった日。');
  await shot(page, '17-sample');
  await button(page, 'おわる').click();
  same('and leaves nothing behind', [await h1(page), await page.evaluate((k) => localStorage.getItem(k), KEY)], ['つらいところに、さわるだけ。', null]);
});

flow('an iPhone is asked to use the home screen first', async (browser) => {
  const page = await open(browser, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  await button(page, 'はじめる').click();
  same('before the first record', await h1(page), 'さきに、ホーム画面へ。');
  await shot(page, '18-home-screen');
  await button(page, '入れずに、はじめる').click();
  same('but nobody is held up', await h1(page), 'どこが、つらい？');
});

flow('a browser that keeps nothing', async (browser) => {
  const page = await open(browser, { init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }) });
  check('it says so', await page.getByText('このブラウザでは、記録をのこせません。').isVisible());
  await button(page, 'とじる').click();
  await button(page, 'はじめる').click();
  await touch(page, 'chest');
  same('and works as long as it is open', await h1(page), '胸は、どんな感じ？');

  const full = await open(browser, { data: sampleData(TODAY), init: () => { const put = Storage.prototype.setItem; Storage.prototype.setItem = function set(k, v) { if (window.isFull) throw new DOMException('full', 'QuotaExceededError'); put.call(this, k, v); }; } });
  await full.evaluate(() => { window.isFull = true; });
  await touch(full, 'head');
  check('a full phone is not hidden', await full.getByText('のこせませんでした。スマホの空きを、たしかめてください。').isVisible());

  const broken = await open(browser);
  await broken.evaluate((k) => localStorage.setItem(k, '{broken'), KEY);
  await broken.reload();
  check('a damaged record is put aside, not lost', (await broken.getByText('前の記録を読めませんでした。').isVisible()) && (await broken.evaluate(() => Object.keys(localStorage).some((k) => k.includes(':broken:')))));
});

flow('less movement', async (browser) => {
  const page = await open(browser, { data: store.updateSettings(store.emptyData(), { startedAt: NOON }), reducedMotion: 'reduce' });
  await touch(page, 'chest');
  await button(page, 'ざわざわ').click();
  same('nothing moves by itself', await page.evaluate(() => document.getAnimations().length), 0);
  await button(page, 'うしろ').click();
  await pass(page, 40);
  check('turning takes no time', (await page.getByText('まえ', { exact: true }).isVisible()) && (await until(async () => (await h1(page)) === 'うしろは、どこ？', 1500)));
});

flow('without a signal', async (browser) => {
  // Both apps live on one address: neither may touch what the other keeps.
  const list = readFileSync(new URL('../../app/akari/sw.js', import.meta.url), 'utf8').split('const PICTURES')
    .map((half) => (half.match(/^ {2}'\.\//gm) || []).length);
  const files = { app: list[0], img: list[1] };
  const page = await open(browser, { path: '/', workers: true });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(`${BASE}/akari/`);
  await page.waitForSelector('#app h1');
  const kept = () => page.evaluate(async () => {
    const out = {};
    for (const k of await caches.keys()) out[k.replace(/-[0-9a-f]{10}$|\d.*$/, '')] = (await (await caches.open(k)).keys()).length;
    return out;
  });
  const ready = await until(async () => {
    const k = await kept();
    const active = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration('./'); return r.scope.endsWith('/akari/') && r.active && r.active.state === 'activated'; });
    return active && k['karada-no-akari-app'] === files.app && k['karada-no-akari-img'] === files.img && k;
  }, 20000);
  check('everything is kept on the phone', ready, JSON.stringify(await kept()));
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('#app h1');
  same('it opens without a signal', await h1(page), 'つらいところに、さわるだけ。');
  await button(page, 'はじめる').click();
  await touch(page, 'chest');
  await button(page, '苦しい').click();
  check('with its pictures and letters', await until(() => page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth) && document.fonts.check('700 20px "Shippori Mincho B1"', '胸') && [...document.fonts].some((f) => f.status === 'loaded'))));
  await page.goto(`${BASE}/akari/sensei/`);
  await page.waitForSelector('#app h1');
  await button(page, '見本を、読み取る').click();
  same('so does the clinic page', await h1(page), SENTENCE);
  await page.goto(`${BASE}/`);
  await page.waitForSelector('h1');
  check('and the older app still opens as itself', (await page.title()).includes('Somatic') && !(await page.locator('.lantern').count()), await page.title());
});

// Whole screens, and what a browser's own bars leave of them (390x664, 375x547).
const SIZES = [[320, 568], [360, 640], [375, 547], [390, 664], [390, 844], [430, 932], [768, 1024], [844, 390], [667, 375], [1280, 800]];
for (const [width, height] of SIZES) {
  flow(`layout ${width}x${height}`, async (browser) => {
    const page = await open(browser, { data: store.addVisit(sampleData(TODAY), addDays(TODAY, -2)), size: { width, height } });
    const found = [];
    const look = async (name) => {
      await pass(page, 1200);
      await page.waitForTimeout(60);
      const bad = await page.evaluate(() => {
        const out = [];
        const root = document.documentElement;
        if (root.scrollWidth > innerWidth + 1) out.push(`the page is ${root.scrollWidth} wide`);
        for (const el of document.querySelectorAll('button, a[href], input, textarea, h1, .chip, .hint, .body, .small')) {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('.sr-only, .turned .turning') || el.classList.contains('sr-only')) continue;
          const name = `${el.className || el.tagName} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 14)}"`;
          const touchable = el.matches('button, a[href], input, textarea') && !el.matches('.file input, [data-part]');
          if (touchable && (r.width < 43.5 || r.height < 43.5)) out.push(`${name} is only ${Math.round(r.width)}x${Math.round(r.height)}`);
          if (el.matches('input, textarea') && !el.matches('.file input') && parseFloat(cs.fontSize) < 16) out.push(`${name} makes an iPhone zoom in`);
          if (el.matches('button') && el.scrollWidth > el.clientWidth + 2) out.push(`${name} is too narrow for its words`);
          if ((r.left < -1 || r.right > innerWidth + 1) && !el.closest('.chips, .scroll')) out.push(`${name} leaves the screen`);
        }
        // Words may not run into the lantern's head on the first screen.
        const under = document.querySelector('.start .under, .start .body, .start p');
        const lantern = document.querySelector('.start .pic');
        if (under && lantern && innerWidth < innerHeight) {
          const l = lantern.getBoundingClientRect();
          const headTop = l.top + (186 / 844) * l.height;
          const words = [...document.querySelectorAll('.start h1, .start p')].filter((el) => el.getBoundingClientRect().top < headTop);
          if (words.some((el) => el.getBoundingClientRect().bottom > headTop + 4)) out.push('the first words run into the lantern');
        }
        const low = document.querySelector('.stage > .low');
        const ask = document.querySelector('.stage h1');
        if (low && ask && innerWidth < innerHeight && ask.getBoundingClientRect().bottom > low.getBoundingClientRect().top) out.push('the question runs into the buttons');
        const scene = document.querySelector('.bed-scene');
        if (scene) {
          const s = scene.getBoundingClientRect();
          const upright = s.height > s.width;
          const u = (upright ? s.height : s.width) / 844;
          for (const el of document.querySelectorAll('.bed-words .chip, .bed-words .btn, .bed-words .plain')) {
            const r = el.getBoundingClientRect();
            // the elbow is 525 units from the left edge of the picture
            if ((upright ? r.bottom - s.top : r.right - s.left) / u > 525) out.push(`"${el.textContent.slice(0, 14)}" lies on the lantern`);
          }
        }
        return out;
      });
      found.push(...bad.map((b) => `${name}: ${b}`));
      if (SHOTS && process.env.ALL_SHOTS) await shot(page, `${width}x${height}-${name}`);
    };
    await page.evaluate((k) => { sessionStorage.setItem('kept', localStorage.getItem(k)); localStorage.removeItem(k); }, KEY);
    await page.reload();
    await page.waitForSelector('#app h1');
    await look('start');
    await page.evaluate((k) => localStorage.setItem(k, sessionStorage.getItem('kept')), KEY);
    await page.reload();
    await page.waitForSelector('#app h1');
    await look('home');
    await page.getByRole('button', { name: '右の肩', exact: true }).evaluate((b) => b.click());
    await look('asking');
    await button(page, 'ざわざわ').click();
    await look('told');
    await button(page, 'そこに、手をあてる').click();
    await look('hand');
    await button(page, '人と話す').click();
    await look('call');
    await button(page, 'もどる').click();
    await look('hand-again');
    await button(page, 'もどる').click();
    await button(page, 'これでいい').click();
    for (const [name, at] of [['ねむり', 'sleep'], ['14日', 'fourteen'], ['そのほか', 'more']]) {
      await go(page, name);
      await look(at);
      if (at === 'fourteen') {
        await page.locator('.lanterns .day').first().click();
        await look('day');
        await page.locator('.row').nth(1).click();
        await look('day-open');
        await button(page, 'もどる').click();
        await button(page, '診察の前と後').click();
        await look('after');
        await button(page, '書いておく').click();
        await look('after-writing');
        await button(page, 'QRを読む').count();
        await button(page, 'もどる').click();
      }
      await button(page, 'もどる').click();
    }
    await go(page, '先生へ');
    await look('tell');
    await button(page, '先生に見せる').click();
    await look('show');
    await button(page, '先生に向ける').click();
    if (!(await turned(page)).inside) found.push('turned: not all of it is on the screen');
    await look('turned');
    await button(page, 'もどす').click();
    await button(page, 'QR').click();
    await look('code');
    await button(page, '先生の画面が、まだのとき').click();
    await look('code-link');
    await button(page, 'もどる').click();
    await button(page, '紙').click();
    await page.waitForSelector('.print-sheet');
    await look('paper');
    await button(page, 'もどる').click();
    await button(page, 'もどる').click();
    await button(page, 'もどる').click();
    await go(page, '枕元');
    await look('bed');
    await page.getByRole('button', { name: '胸', exact: true }).evaluate((b) => b.click());
    await look('bed-lit');
    await button(page, 'ざわざわ').click();
    await look('bed-wish');
    await button(page, '朝ごはんを、おまかせ').click();
    await look('bed-note');
    await button(page, 'わかった').click();
    await look('bed-done');
    await page.clock.setSystemTime(new Date('2026-12-24T03:10:00+09:00'));
    await button(page, 'おわる').click();
    await pass(page, 16000);
    await go(page, '枕元');
    await look('night');
    await page.getByRole('button', { name: '頭', exact: true }).evaluate((b) => b.click());
    await look('night-lit');
    same(`everything fits at ${width}x${height}`, found, []);
  });
}

for (const [width, height] of [[1920, 1080], [1366, 768], [1024, 768], [768, 1024], [390, 844]]) {
  flow(`clinic layout ${width}x${height}`, async (browser) => {
    const page = await open(browser, { path: '/akari/sensei/', size: { width, height } });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const over = [await wide()];
    await button(page, '見本を、読み取る').click();
    over.push(await wide());
    const table = await page.locator('.scroll').evaluate((el) => el.scrollWidth - el.clientWidth);
    await button(page, 'ひとことを、返す').click();
    await page.waitForTimeout(400);
    over.push(await wide());
    check(`the clinic page fits at ${width}x${height}`, over.every((n) => n <= 1) && table <= 1, `${over} table ${table}`);
    if (width >= 1366) check(`on one screen at ${width}x${height}`, await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  });
}

// ---------------------------------------------------------------- a camera

/** One picture as a tiny film (YUV4MPEG2), which Chromium can take for a camera. */
async function film(browser, png, file, { turn = 7, scale = 0.62 } = {}) {
  const page = await browser.newPage();
  const luma = await page.evaluate(async ([src, angle, size]) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const ctx = c.getContext('2d');
    const room = ctx.createLinearGradient(0, 0, 640, 480);
    room.addColorStop(0, '#5a5248');
    room.addColorStop(1, '#1d2230');
    ctx.fillStyle = room;
    ctx.fillRect(0, 0, 640, 480);
    ctx.translate(340, 235);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.filter = 'blur(0.8px) brightness(0.86)';
    const h = 480 * size;
    const w = (h * im.width) / im.height;
    ctx.drawImage(im, -w / 2, -h / 2, w, h);
    const d = ctx.getImageData(0, 0, 640, 480).data;
    let out = '';
    for (let i = 0; i < d.length; i += 4) out += String.fromCharCode(Math.max(0, Math.min(255, Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] + ((i * 7919) % 13) - 6))));
    return btoa(out);
  }, [`data:image/png;base64,${png.toString('base64')}`, turn, scale]);
  await page.close();
  const frame = Buffer.concat([Buffer.from('FRAME\n'), Buffer.from(luma, 'base64'), Buffer.alloc(640 * 480 / 2, 128)]);
  writeFileSync(file, Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F15:1 Ip A1:1 C420jpeg\n'), frame, frame, frame]));
}

flow('through a camera', async (browser) => {
  const folder = mkdtempSync(join(tmpdir(), 'akari-'));
  const withCamera = (file) => chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${file}`] });
  try {
    const phone = await open(browser, { data: sampleData(TODAY) });
    await go(phone, '先生へ');
    await button(phone, '先生に見せる').click();
    await button(phone, 'QR').click();
    await film(browser, await phone.locator('.square-code').screenshot(), join(folder, 'phone.y4m'));
    const clinic = await open(browser, { path: '/akari/sensei/', size: { width: 1280, height: 800 } });
    await button(clinic, '見本を、読み取る').click();
    await button(clinic, 'ひとことを、返す').click();
    await film(browser, await clinic.locator('.slip .qr').screenshot(), join(folder, 'reply.y4m'), { turn: -5 });

    const [desk, hand] = await Promise.all([withCamera(join(folder, 'phone.y4m')), withCamera(join(folder, 'reply.y4m'))]);
    const seen = await open(desk, { path: '/akari/sensei/', size: { width: 1280, height: 800 } });
    await button(seen, 'カメラを使う').first().click();
    check('the clinic\'s camera reads a phone', await until(async () => (await pass(seen, 300), (await h1(seen)) === SENTENCE), 15000), await h1(seen));
    check('and is switched off again', await until(() => seen.evaluate(() => !document.querySelector('video'))));

    const back = await open(hand, { data: store.addVisit(sampleData(TODAY), TODAY) });
    await go(back, '14日');
    await button(back, '診察の前と後').click();
    await button(back, 'QRを読む').click();
    check('the phone\'s camera reads the doctor\'s word', await until(async () => (await pass(back, 300), (await back.locator('.said').count()) && (await back.locator('.said').innerText()) === 'ねむった時間も、つけてみてください。'), 15000), await h1(back));
    await Promise.all([desk.close(), hand.close()]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

flow('a camera that says no', async (browser) => {
  const page = await open(browser, { path: '/akari/sensei/', size: { width: 1280, height: 800 }, init: () => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; } });
  await button(page, 'カメラを使う').first().click();
  check('it is said, and there are other ways', (await until(() => page.getByText('カメラが、使えません。').isVisible())) && (await page.getByText('カメラがないとき').isVisible()));
});

const only = (process.env.ONLY || '').split(',').filter(Boolean);
const queue = flows.filter((f) => !only.length || only.some((w) => f.name.includes(w)));
const browser = await chromium.launch();
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const mine = [];
      const seen = { newContext: async (o) => { const c = await browser.newContext(o); mine.push(c); return c; }, newPage: () => browser.newPage() };
      try {
        await f.fn(seen);
      } catch (e) {
        check(`${f.name} runs to its end`, false, String(e.message || e).split('\n').slice(0, 4).join(' '));
        if (SHOTS) for (const c of mine) for (const p of c.pages()) await p.screenshot({ path: join(SHOTS, `failed-${f.name.replace(/\W+/g, '-')}.png`) }).catch(() => {});
      }
      await Promise.all(mine.map((c) => c.close().catch(() => {})));
    }
  }),
);
await browser.close();

check('no errors and no requests to other addresses', troubles.length === 0, [...new Set(troubles)].slice(0, 6).join(' | '));
const failed = results.filter((r) => !r.ok);
for (const r of results) if (!r.ok || !process.env.QUIET) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.ok || !r.detail ? '' : ` — ${r.detail}`}`);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
