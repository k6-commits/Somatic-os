// How long the night was: a round lantern that fills with light, one rib for every half hour.

import { html, useRef, useState } from '../vendor/preact-htm.js';
import { SLEEP_MAX, setSleep } from '../store.js';
import { addDays, slash, sleepWords } from '../dates.js';
import { img } from '../figure.js';
import { Ask, Top, buzz } from '../ui.js';

const STEP = 30;
const FULL = 600; // the lantern is full at ten hours
const BOTTOM = 595; // the ball, in picture units (390 × 844)
const TOP = 280;

/** Last night, or the most recent night that was recorded, or six hours: only a place to start from. */
function startFrom(data, key) {
  for (let i = 0; i < 8; i++) {
    const day = data.days[addDays(key, -i)];
    if (day && day.sleep !== null) return Math.round(day.sleep / STEP) * STEP;
  }
  return 360;
}

export function Sleep({ app, params }) {
  const { data, update, nav, today } = app;
  const key = params.key || today;
  const saved = data.days[key] ? data.days[key].sleep : null;
  const [min, setMin] = useState(() => (saved !== null ? saved : startFrom(data, key)));
  const [touched, setTouched] = useState(saved !== null);
  const box = useRef(null);
  const dragging = useRef(false);

  const set = (next) => {
    const m = Math.max(0, Math.min(SLEEP_MAX, next));
    if (Math.floor(m / 60) !== Math.floor(min / 60)) buzz(6);
    setMin(m);
    setTouched(true);
  };
  const fromFinger = (e) => {
    const r = box.current.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * 844;
    const m = ((BOTTOM - y) / (BOTTOM - TOP)) * FULL;
    set(Math.min(FULL, Math.max(0, Math.round(m / STEP) * STEP)));
  };
  const lit = Math.min(1, min / FULL);
  const words = min === 0 ? 'ねむれなかった' : `${sleepWords(min)}くらい`;
  const done = (value) => {
    update((d) => setSleep(d, key, value));
    nav.back();
  };

  return html`<main class="stage">
    <div class="lantern" onPointerDown=${(e) => { dragging.current = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture */ } fromFinger(e); }}
      onPointerMove=${(e) => dragging.current && fromFinger(e)} onPointerUp=${() => { dragging.current = false; }} onPointerCancel=${() => { dragging.current = false; }}>
      <div class="scene" aria-hidden="true">
        <div class="room"></div>
        <div class="pic" ref=${box}><img class="fill" src=${img('sleep/base')} alt="" draggable=${false} /></div>
        <div class="shade" style=${{ opacity: 0.2 }}></div>
        <div class="pic" style=${{ '--y': BOTTOM - (BOTTOM - TOP) * lit + 4 }}>
          <img class="fill lamp glow" src=${img('sleep/glow')} alt="" style=${{ opacity: lit }} draggable=${false} />
          ${min > 0 && html`<div class="fill lamp ball" style=${{ '--hy': BOTTOM - ((BOTTOM - TOP) * lit) / 2 - 10, '--hr': 60 + 92 * lit }}>
            <img class="fill" src=${img('sleep/ball')} alt="" draggable=${false} />
            <div class="fill heart"></div>
          </div>`}
        </div>
      </div>
      <div class="pic"><div class="slider" role="slider" tabindex="0" aria-label="ねむった時間" aria-orientation="vertical" aria-valuemin="0" aria-valuemax=${SLEEP_MAX} aria-valuenow=${min} aria-valuetext=${words}
        onKeyDown=${(e) => {
          const step = { ArrowUp: STEP, ArrowRight: STEP, PageUp: 120, ArrowDown: -STEP, ArrowLeft: -STEP, PageDown: -120 }[e.key];
          if (!step) return;
          e.preventDefault();
          set(min + step);
        }}></div></div>
    </div>
    <${Top} app=${app} title=${key === today ? 'ゆうべのねむり' : `${slash(key)}の前の晩`} />
    <div class="ask-row" aria-live="polite"><${Ask}>${touched ? `${words}。` : 'どれくらい、ねむれた？'}<//></div>
    <div class="low">
      <div class="steps">
        <button type="button" class="round" aria-label="30分、へらす" disabled=${min <= 0} onClick=${() => set(min - STEP)}>−</button>
        <button type="button" class="btn" onClick=${() => done(min)}>これでいい</button>
        <button type="button" class="round" aria-label="30分、ふやす" disabled=${min >= SLEEP_MAX} onClick=${() => set(min + STEP)}>＋</button>
      </div>
      <button type="button" class="plain center" onClick=${() => done(null)}>わからない</button>
    </div>
  </main>`;
}
