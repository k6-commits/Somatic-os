// The lantern to touch, and the hand laid on it. One screen, so the light never jumps.

import { html, useEffect, useMemo, useRef, useState } from '../vendor/preact-htm.js';
import { FEEL, FEELS, GROUP, PART } from '../parts.js';
import { DAY_START_HOUR, NIGHT_START_HOUR, addDays, hourWords, isNight, md } from '../dates.js';
import { addMark, removeMark, setCalm, setFeel } from '../store.js';
import { compareReady, untilVisit } from '../record.js';
import { Lantern } from '../figure.js';
import { Ask, BackButton, CallButton, Icon, buzz } from '../ui.js';

const WAITING = {
  front: [{ part: 'chest', level: 0.34, beat: 'omoi' }, { part: 'belly', level: 0.26, beat: 'omoi' }],
  back: [{ part: 'waist', level: 0.34, beat: 'omoi' }, { part: 'back', level: 0.2, beat: 'omoi' }],
};
// Nothing hurts today: the whole body is lit, a little warmer in the middle.
const CALM = {
  front: [{ part: 'chest', level: 0.5, ember: 0.3, beat: 'nazo' }, { part: 'belly', level: 0.3, ember: 0.3, beat: 'nazo' }],
  back: [{ part: 'back', level: 0.45, ember: 0.3, beat: 'nazo' }, { part: 'waist', level: 0.3, ember: 0.3, beat: 'nazo' }],
};
const BREATHS = 3;

/** '胸', '胸と腰', '胸、腰、頭' */
export function places(marks) {
  const names = [...new Set(marks.map((m) => GROUP[PART[m.part].group].name))];
  return names.length === 2 ? names.join('と') : names.join('、');
}

/** A lamp lit in the night, still without a word. */
export function wordless(data, now, today) {
  for (const key of [today, addDays(today, -1)]) {
    const day = data.days[key];
    for (const m of day ? [...day.marks].reverse() : []) {
      if (m.feel || !m.at) continue;
      const at = new Date(m.at);
      const h = at.getHours();
      if ((h >= NIGHT_START_HOUR || h < DAY_START_HOUR) && now - at < 16 * 3600000) return { key, part: m.part, at: m.at };
    }
  }
  return null;
}

export function Touch({ app, params, hand }) {
  const { data, update, nav, now, today, held: cur, setHeld: setCur } = app;
  const past = Boolean(params.day) && params.day !== today;
  const key = params.day || today;
  const mark = cur && ((data.days[cur.key] || { marks: [] }).marks.find((m) => m.part === cur.part && m.at === cur.at) || null);
  const [side, setSide] = useState(() => ({ back: Boolean(mark && PART[mark.part].back), turning: false, ask: null, asked: 0 }));
  const [breath, setBreath] = useState({ n: 0, down: false, touched: false });
  const since = useRef(0);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    clearTimeout(timer.current);
    setBreath({ n: 0, down: false, touched: false });
  }, [hand]);

  const day = data.days[key] || { marks: [], sleep: null, calm: null };
  const here = mark && PART[mark.part].back === side.back ? mark : null;
  const name = here ? PART[here.part].name : '';
  const calm = Math.min(1, Math.floor(breath.n + 0.02) / BREATHS);
  const turnTo = (back) => setSide((s) => ({ ...s, ask: back, asked: s.asked + 1 }));

  const tap = (part) => {
    buzz();
    if (here && here.part === part) {
      if (here.feel) update((d) => setFeel(d, cur.key, cur.part, cur.at, null));
      else {
        update((d) => removeMark(d, cur.key, cur.part, cur.at));
        setCur(null);
      }
      return;
    }
    const at = past ? null : new Date().toISOString();
    // Until there is a word for it, the light follows the finger.
    update((d) => addMark(mark && !mark.feel && !cur.night ? removeMark(d, cur.key, cur.part, cur.at) : d, key, part, at));
    setCur({ key, part, at });
  };
  const pick = (feel) => update((d) => setFeel(d, cur.key, cur.part, cur.at, feel));

  const start = () => {
    if (breath.down || breath.n >= BREATHS) return;
    since.current = Date.now();
    buzz(10);
    setBreath((b) => ({ ...b, down: true, touched: true }));
  };
  const stop = () => {
    if (!breath.down) return;
    const n = breath.n + (Date.now() - since.current > 1100 ? 1 : 0);
    setBreath((b) => ({ ...b, down: false, n: Math.min(n, BREATHS - 0.01) }));
    if (n >= BREATHS) timer.current = setTimeout(() => setBreath((b) => ({ ...b, n: BREATHS })), 2600);
  };

  const lamps = useMemo(() => {
    if (hand) {
      if (!mark) return [];
      return [{ part: mark.part, feel: mark.feel, level: breath.down ? 1 : 0.95 - 0.3 * calm, tone: 1 - calm, beat: !breath.down && calm < 0.3 ? mark.feel : null, pace: breath.down ? 3600 : 4200 }];
    }
    const latest = new Map(day.marks.map((m) => [m.part, m]));
    if (mark) latest.delete(mark.part);
    const rest = [...latest.values()].map((m) => ({ part: m.part, level: here ? 0.42 : 0.86, ember: here ? 0.7 : 0.42, beat: null }));
    if (mark) return [...rest, { part: mark.part, feel: mark.feel, level: 1, beat: mark.feel }];
    if (rest.length) return rest;
    return (day.calm ? CALM : WAITING)[side.back ? 'back' : 'front'];
  }, [hand, mark && mark.part, mark && mark.feel, Boolean(here), day, side.back, breath.down, calm]);

  const asking = !hand && !side.turning && here && !here.feel;
  const told = !hand && !side.turning && here && here.feel;
  const fresh = !hand && !side.turning && !here;
  const done = hand && breath.n >= BREATHS;

  let title;
  if (hand) title = done ? '体ぜんぶで、持てた。' : breath.down ? 'すって。' : breath.touched ? 'はいて。' : name === '手' ? '手を、かさねる。' : `${name}に、手をあてる。`;
  else if (asking) title = cur.night ? `${hourWords(cur.at)}の、${name}は？` : `${name}は、どんな感じ？`;
  else if (told) title = `${name}が、${FEEL[here.feel].told}`;
  else if (past) title = `${md(key)}は、どこ？`;
  else if (day.calm) title = 'きょうは、平気。';
  else title = side.back ? 'うしろは、どこ？' : 'どこが、つらい？';

  const pending = fresh && !past ? wordless(data, now, today) : null;
  const first = !Object.keys(data.days).length;
  const leave = () => {
    setCur(null);
    if (past) nav.back();
  };

  return html`<main class="stage">
    <${Lantern} lamps=${lamps} side=${side} onSide=${(s) => setSide((x) => ({ ...x, ...s }))} onTap=${hand ? null : tap} still=${hand}
      all=${hand ? Math.min(1, calm + (breath.down ? 0.18 : 0)) : fresh ? (day.calm ? 1 : day.marks.length ? 0.13 : 0) : 0} allPace=${hand ? (breath.down ? 3600 : 4200) : 1400}
      shade=${hand ? 0.42 - 0.2 * calm : here || side.turning ? 0.42 : day.calm ? 0.2 : day.marks.length ? 0.3 : 0.14}
      label=${side.back ? 'うしろを向いた、体の形のあかり' : '体の形のあかり'} />
    <div class="top">
      ${hand || params.day
        ? html`<${BackButton} onClick=${hand ? nav.back : () => { setCur(null); nav.back(); }} />`
        : null}
      ${!hand && html`<button type="button" class="pill turn" onClick=${() => turnTo(!side.back)}><${Icon} name="turn" size=${22} />${side.back ? 'まえ' : 'うしろ'}</button>`}
      <${CallButton} nav=${nav} />
    </div>
    <div class="ask-row" aria-live="polite"><${Ask}>${title}<//></div>
    <div class="low">
      ${fresh && html`
        ${first
          ? html`<p class="hint">さわると、そこに灯がともります。<br />なぞると、くるっと回ります。</p>`
          : pending
            ? html`<button type="button" class="offer" onClick=${() => { setCur({ ...pending, night: true }); if (PART[pending.part].back !== side.back) turnTo(PART[pending.part].back); }}>${hourWords(pending.at)}の${GROUP[PART[pending.part].group].name}に、言葉をつける</button>`
            : past
              ? html`<button type="button" class="offer" onClick=${nav.back}>これでいい</button>`
              : html`<${Offer} app=${app} day=${day} />`}
        ${!past && html`<${Nav} app=${app} day=${day} />`}
      `}
      ${asking && html`
        <button type="button" class="plain center" onClick=${() => tap(here.part)}>とりけす</button>
        <div class="feels" role="group" aria-label="どんな感じ">
          ${FEELS.map((f) => html`<button key=${f.id} type="button" onClick=${() => pick(f.id)}>${f.name}</button>`)}
        </div>
      `}
      ${told && html`
        <p class="hint">言葉は、これだけで足ります。</p>
        <div class="btns">
          <button type="button" class="btn ghost" onClick=${leave}>これでいい</button>
          ${!past && html`<button type="button" class="btn wide" onClick=${() => nav.go('Hand')}>そこに、手をあてる</button>`}
        </div>
      `}
      ${done && html`
        <p class="hint">${name}だけに、持たせなくていい。</p>
        <div class="btns">
          <button type="button" class="btn ghost" onClick=${() => setBreath({ n: 0, down: false, touched: false })}>もう一度</button>
          <button type="button" class="btn wide" onClick=${() => { setCur(null); nav.back(); }}>これでいい</button>
        </div>
      `}
    </div>
    ${hand && !done && html`
      <button type="button" class=${`press ${breath.down ? 'on' : ''}`}
        onPointerDown=${(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } start(); }}
        onPointerUp=${stop} onPointerCancel=${stop} onContextMenu=${(e) => e.preventDefault()}
        onKeyDown=${(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); start(); } }}
        onKeyUp=${(e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }}
        onBlur=${stop}>おさえる</button>
      <p class="press-hint">${breath.touched ? `あと${BREATHS - Math.floor(breath.n + 0.02)}回` : '押しながら、すう。はなして、はく。'}</p>
    `}
  </main>`;
}

/** The one thing worth offering now, above the way to the other screens. */
function Offer({ app, day }) {
  const { data, update, nav, now, today } = app;
  if (isNight(now) && !day.marks.length && !day.calm) return html`<button type="button" class="offer" onClick=${() => nav.go('Bed')}>枕元に、置いておく</button>`;
  if (!day.marks.length && !day.calm) return html`<button type="button" class="offer" onClick=${() => { buzz(); update((d) => setCalm(d, today, new Date().toISOString())); }}>きょうは、どこも平気</button>`;
  if (day.sleep === null) return html`<button type="button" class="offer" onClick=${() => nav.go('Sleep')}>ゆうべのねむりを、のこす</button>`;
  if ([0, 1].includes(untilVisit(data, today))) return html`<button type="button" class="offer" onClick=${() => nav.go('Tell')}>${untilVisit(data, today) ? 'あした' : 'きょう'}、病院。言葉を、用意する</button>`;
  if (compareReady(data, today)) return html`<button type="button" class="offer" onClick=${() => nav.go('After')}>診察の前と後を、くらべる</button>`;
  return html`<button type="button" class="status plain" onClick=${() => nav.go('Day', { key: today })}>きょうは、${day.calm ? 'どこも平気' : places(day.marks)}。</button>`;
}

function Nav({ app, day }) {
  const { data, nav, today } = app;
  const items = [
    ['Sleep', 'moon', 'ねむり', day.sleep === null],
    ['Fourteen', 'days', '14日'],
    ['Tell', 'doctor', '先生へ', [0, 1].includes(untilVisit(data, today))],
    ['Bed', 'bed', '枕元'],
    ['More', 'more', 'そのほか'],
  ];
  return html`<nav class="nav" aria-label="ほかの画面">
    ${items.map(([to, icon, name, dot]) => html`<button key=${to} type="button" class=${dot ? 'dot' : ''} onClick=${() => nav.go(to)}><${Icon} name=${icon} />${name}</button>`)}
  </nav>`;
}
