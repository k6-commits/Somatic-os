// The lantern by the bed. The phone lies on its side and stays on. At night a touch is enough;
// the words, and a wish for the family, wait until morning.

import { html, useEffect, useMemo, useRef, useState } from '../vendor/preact-htm.js';
import { FEELS, GROUP, PART, PARTS } from '../parts.js';
import { DAY_START_HOUR, hm, hourWords, isNight } from '../dates.js';
import { addMark, removeMark, seeWish, setFeel, setWish } from '../store.js';
import { img, stillness } from '../figure.js';
import { useAwake } from '../awake.js';
import { isIPhone } from '../home.js';
import { Icon, buzz } from '../ui.js';
import { wordless } from './touch.js';

// Where each part is in the bedside picture (844 × 390).
const BOX = {
  head: [577, 24, 71, 72], throat: [587, 96, 50, 45], shoulderR: [531, 119, 48, 53], shoulderL: [646, 119, 48, 53],
  chest: [578, 140, 68, 52], belly: [574, 192, 76, 53], hands: [565, 245, 94, 45], legR: [493, 290, 94, 53], legL: [637, 290, 94, 53],
};
const WISHES = [
  { id: 'quiet', name: 'そっとしておいて', note: 'きょうは、\nそっとしておいて。' },
  { id: 'hand', name: '背中に、手を', note: '背中に、\n手をあてて。' },
  { id: 'food', name: '朝ごはんを、おまかせ', note: '朝ごはんを、\nおねがい。' },
  { id: 'none', name: 'とくに、ない' },
];
const DIM_AFTER_MS = 40 * 1000;
const DARK_FROM_HOUR = 19;

function nearest(x, y) {
  let best = null;
  for (const [id, [bx, by, w, h]] of Object.entries(BOX)) {
    const out = Math.hypot(Math.max(bx - x, 0, x - bx - w), Math.max(by - y, 0, y - by - h));
    const off = Math.hypot((x - bx - w / 2) / w, (y - by - h / 2) / h);
    if (out <= 30 && (!best || out < best.out - 0.01 || (Math.abs(out - best.out) <= 0.01 && off < best.off))) best = { id, out, off };
  }
  return best && best.id;
}

export function Bed({ app }) {
  const { data, update, nav, now, today } = app;
  const awake = useAwake();
  const hours = now.getHours();
  const dark = isNight(now) || hours >= DARK_FROM_HOUR;
  // Opened in daylight with a light left from the night: that one first. At night, a light of the last
  // half hour is still on, for instance after a call.
  const found = useMemo(() => wordless(data, now, today), []);
  const [step, setStep] = useState(!dark && found ? 'feel' : 'night');
  const [mark, setMark] = useState(found && (!dark || now - new Date(found.at) < 30 * 60000) ? found : null);
  const [sun, setSun] = useState(!dark);
  const [wish, setChoice] = useState(null);
  const [quiet, setQuiet] = useState(false); // nobody has touched it for a while
  const [tip, setTip] = useState(true);
  const scene = useRef(null);
  const timer = useRef(0);

  const stir = () => {
    setQuiet(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setQuiet(true);
      setTip(false);
    }, DIM_AFTER_MS);
  };
  useEffect(() => {
    stir();
    ['night', 'morning'].forEach((n) => { new Image().src = img(`bed/${n}`); });
    return () => clearTimeout(timer.current);
  }, []);

  // The room grows dark by itself in the evening, but never light: that waits for a touch, so that
  // a bright screen cannot wake someone who has only just fallen asleep.
  useEffect(() => {
    if (dark && step === 'night') setSun(false);
  }, [dark]);
  const morning = !sun && hours >= DAY_START_HOUR && hours < 12;

  const tap = (e) => {
    stir();
    if (step !== 'night') return;
    setTip(false);
    let id;
    const button = e.target.closest('[data-part]');
    if (e.detail === 0) id = button && button.dataset.part;
    else {
      // The picture may be turned a quarter, when the phone itself stays upright.
      const r = scene.current.getBoundingClientRect();
      const upright = r.height > r.width;
      const u = (upright ? r.height : r.width) / 844;
      id = upright ? nearest((e.clientY - r.top) / u, (r.right - e.clientX) / u) : nearest((e.clientX - r.left) / u, (e.clientY - r.top) / u);
    }
    if (!id) return;
    buzz();
    const again = mark && mark.part === id;
    const at = new Date().toISOString();
    // Within a minute the light follows the finger; later it is a new one.
    const moving = mark && Date.now() - new Date(mark.at) < 60000;
    update((d) => {
      const base = moving ? removeMark(d, mark.key, mark.part, mark.at) : d;
      return moving && again ? base : addMark(base, today, id, at);
    });
    setMark(moving && again ? null : { key: today, part: id, at });
    if (sun && !(moving && again)) setStep('feel');
  };

  const wake = () => {
    setSun(true);
    // Every light of the night gets its word before the wish.
    const left = wordless(data, new Date(), today);
    if (left) {
      setMark(left);
      setStep('feel');
    } else setStep('wish');
  };
  const say = (feel) => {
    const d = setFeel(data, mark.key, mark.part, mark.at, feel);
    update((x) => setFeel(x, mark.key, mark.part, mark.at, feel));
    const left = wordless(d, new Date(), today);
    if (left) setMark(left);
    else setStep('wish');
  };
  const undo = () => {
    const d = removeMark(data, mark.key, mark.part, mark.at);
    update((x) => removeMark(x, mark.key, mark.part, mark.at));
    const left = wordless(d, new Date(), today);
    if (left) setMark(left);
    else nav.back();
  };
  const choose = (id) => {
    const iso = new Date().toISOString();
    update((d) => setWish(d, today, id, iso));
    if (id === 'none') nav.back();
    else {
      setChoice(id);
      setStep('note');
    }
  };

  const name = mark ? GROUP[PART[mark.part].group].name : '';
  const hour = mark ? hourWords(mark.at) : '';
  const note = WISHES.find((w) => w.id === wish);
  const from = data.settings.name ? `${data.settings.name}から、家族へ` : '家族へ';
  // The clock moves a little every few minutes, so that it does not burn into the screen.
  const drift = useMemo(() => {
    const i = Math.floor(now.getTime() / 180000) % 8;
    return { transform: `translate(${[0, 3, 5, 3, 0, -3, -5, -3][i]}px, ${[0, 2, 0, -2, -4, -2, 0, 2][i]}px)` };
  }, [Math.floor(now.getTime() / 180000)]);
  const level = step === 'night' ? (quiet ? 0.42 : 1) : step === 'done' ? 0 : 0.6;

  return html`<main class=${`bed ${sun ? 'sun' : ''} ${quiet && step === 'night' ? 'quiet' : ''}`} onClick=${tap}>
    <div class="bed-scene" ref=${scene}>
      <img class="fill" src=${img('bed/night')} alt=${sun ? '' : '夜の部屋に、人の形のあかりがある'} draggable=${false} />
      <img class="fill slow" src=${img('bed/morning')} alt=${sun ? '朝の部屋に、人の形のあかりがある' : ''} style=${{ opacity: sun ? 1 : 0 }} draggable=${false} />
      ${mark && html`<img key=${mark.part} class="fill lamp" src=${img(`bed/${mark.part}`)} alt="" style=${{ opacity: level, transitionDuration: step === 'night' && !quiet ? '900ms' : stillness() ? '0ms' : '2400ms' }} draggable=${false} />`}
      <img class="fill slow" src=${img('bed/warm')} alt="" style=${{ opacity: step === 'done' ? 1 : 0 }} draggable=${false} />
      ${step === 'night' && html`<div role="group" aria-label="つらいところ">${PARTS.filter((p) => BOX[p.id]).map((p) => {
        const [x, y, w, h] = BOX[p.id];
        return html`<button key=${p.id} type="button" data-part=${p.id} aria-label=${p.name} aria-pressed=${mark && mark.part === p.id ? 'true' : 'false'}
          style=${{ left: `${x / 8.44}%`, top: `${y / 3.9}%`, width: `${w / 8.44}%`, height: `${h / 3.9}%` }}></button>`;
      })}</div>`}
    </div>
    <div class="bed-shade" aria-hidden="true"></div>

    <div class="bed-words">
      ${step === 'night' && html`
        <h1 class="clock" tabindex="-1" style=${drift}><time>${hm(now)}</time></h1>
        <p class="bed-say" aria-live="polite">${mark ? `${name}。のこしました。言葉は、朝でいい。` : 'つらいところに、さわるだけ。'}</p>
        ${morning || (mark && app.sample)
          ? html`<button type="button" class="btn ghost" onClick=${(e) => { e.stopPropagation(); wake(); }}>${morning ? 'おきた' : '朝になったら'}</button>`
          : sun
            ? html`<button type="button" class="btn ghost" onClick=${(e) => { e.stopPropagation(); setStep('wish'); }}>家族に、ひとこと</button>`
            : !mark && tip && html`<p class="bed-tip">${awake === 'off' ? `しばらくすると、画面が消えます。${isIPhone() ? '設定の「自動ロック」を「なし」にすると、ついたままです。' : ''}` : '画面は、ついたままです。充電しながら、置いてください。'}</p>`}
        ${mark && !sun && html`<button type="button" class="plain" onClick=${(e) => { e.stopPropagation(); nav.go('Call'); }}>人と話す</button>`}
      `}
      ${step === 'feel' && html`
        <p class="bed-time">${hm(now)}</p>
        <h1 class="bed-title" tabindex="-1">${hour}に、${name}。</h1>
        <p class="bed-say">${dark || new Date(mark.at).getHours() < DAY_START_HOUR || now - new Date(mark.at) > 3600000 ? 'どんな感じでしたか？' : 'どんな感じですか？'}</p>
        <div class="bed-chips">
          ${FEELS.filter((f) => f.id !== 'nazo').map((f) => html`<button key=${f.id} type="button" class="chip" onClick=${() => say(f.id)}>${f.name}</button>`)}
          <button type="button" class="chip" onClick=${() => say('nazo')}>おぼえていない</button>
        </div>
        <button type="button" class="plain" onClick=${undo}>まちがえて、さわった</button>
      `}
      ${step === 'wish' && html`
        <p class="bed-time">${hm(now)}</p>
        <h1 class="bed-title" tabindex="-1">きょう、してほしいことは？</h1>
        <div class="bed-chips">${WISHES.map((w) => html`<button key=${w.id} type="button" class="chip" onClick=${() => choose(w.id)}>${w.name}</button>`)}</div>
      `}
      ${step === 'note' && html`
        <p class="bed-time own">${from}</p>
        <h1 class="bed-wish" tabindex="-1">${note.note}</h1>
        <p class="bed-say">${mark ? `${hour}に、${name}がつらかった。` : ''}</p>
        <div class="btns">
          <button type="button" class="btn" onClick=${() => { const iso = new Date().toISOString(); update((d) => seeWish(d, today, iso)); setStep('done'); }}>わかった</button>
          <button type="button" class="btn ghost" onClick=${() => setStep('wish')}>えらびなおす</button>
        </div>
      `}
      ${step === 'done' && html`
        <p class="bed-time">「${note.note.replace('\n', '')}」</p>
        <h1 class="bed-wish" tabindex="-1">わかった、って。</h1>
        <div class="btns"><button type="button" class="btn ghost" onClick=${() => nav.back()}>おわる</button></div>
      `}
    </div>
    <button type="button" class="square bed-close" aria-label="枕元の画面を、おわる" onClick=${(e) => { e.stopPropagation(); nav.back(); }}><${Icon} name="close" /></button>
  </main>`;
}
