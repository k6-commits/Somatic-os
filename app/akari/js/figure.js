// The paper lantern in the shape of a body. Every part has its own picture of light, which is added
// ("screen") to the unlit lantern. A feeling tints that light and gives it a rhythm (css/akari.css).

import { html, useEffect, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { PART, PARTS } from './parts.js';

export const img = (path) => new URL(`../img/${path}.webp`, import.meta.url).href;
const lampSrc = (part) => img(`${PART[part].back ? 'back' : 'front'}/${part}`);
export const stillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The colour of each feeling. "Don't know" keeps the lantern's own colour.
const TINT = { omoi: [255, 145, 72], ita: [255, 90, 60], kuru: [255, 116, 104], zawa: [255, 223, 154], kara: [143, 182, 245] };
const W = 780;
const H = 1688;

/** Paint one lamp in the colour of a feeling: tint, then half as bright again, then a little richer. */
function paint(canvas, source, feel) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(source, 0, 0, W, H);
  const image = ctx.getImageData(0, 0, W, H);
  const d = image.data;
  const [tr, tg, tb] = TINT[feel].map((c) => (c / 255) * 1.5);
  const grey = feel === 'kara';
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a) {
      let r = d[i] * a;
      let g = d[i + 1] * a;
      let b = d[i + 2] * a;
      if (grey) r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = Math.min(255, r * tr);
      g = Math.min(255, g * tg);
      b = Math.min(255, b * tb);
      d[i] = 1.197 * r - 0.179 * g - 0.018 * b;
      d[i + 1] = -0.053 * r + 1.071 * g - 0.018 * b;
      d[i + 2] = -0.053 * r - 0.179 * g + 1.232 * b;
    }
    d[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

function Tinted({ part, feel }) {
  const ref = useRef(null);
  useEffect(() => {
    let gone = false;
    const source = new Image();
    source.src = lampSrc(part);
    source.decode().then(
      () => {
        if (gone || !ref.current) return;
        paint(ref.current, source, feel);
        ref.current.classList.add('ready');
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [part, feel]);
  return html`<canvas ref=${ref} class="fill tinted" width=${W} height=${H}></canvas>`;
}

/**
 * One lamp. `level` is how bright it is, `beat` lets it move with its feeling, `tone` is how much of the feeling's colour is left,
 * `ember` warms a lamp that is turned low. */
function Lamp({ part, feel, level, beat, pace, tone = 1, ember = 0 }) {
  return html`<div class="fill lamp" style=${{ opacity: level, transitionDuration: `${pace || 900}ms`, '--tone': tone, '--pace': `${pace || 900}ms` }}>
    <div class=${`fill flame ${beat ? `beat-${beat}` : ''}`}>
      <img class="fill" src=${lampSrc(part)} alt="" draggable=${false} />
      ${TINT[feel] && html`<${Tinted} key=${feel} part=${part} feel=${feel} />`}
      <div class="fill ember" style=${{ opacity: ember }}></div>
    </div>
  </div>`;
}

/** Lamps that were put out stay for a moment, so that they can fade. */
function useFading(lamps) {
  const kept = useRef(new Map());
  const [, redraw] = useState(0);
  const lit = new Set(lamps.map((l) => l.part));
  for (const l of lamps) kept.current.set(l.part, l);
  for (const [part, l] of kept.current) if (!lit.has(part) && l.level) kept.current.set(part, { ...l, level: 0, pace: 500 });
  const waiting = kept.current.size > lamps.length;
  useEffect(() => {
    if (!waiting) return undefined;
    const id = setTimeout(() => {
      for (const [part, l] of kept.current) if (!l.level) kept.current.delete(part);
      redraw((n) => n + 1);
    }, 700);
    return () => clearTimeout(id);
  });
  return [...kept.current.values()];
}

// Sixteen frames of the lantern turning round, loaded when there is time for them.
const FRAMES = 16;
let frames = null;
function loadFrames() {
  if (frames) return;
  frames = Array.from({ length: FRAMES }, (_, i) => {
    const im = new Image();
    im.src = img(`turn/${String(i).padStart(2, '0')}`);
    im.decode().catch(() => {});
    return im;
  });
}
/** Fetch the pictures of one side ahead of time, so that the first touch lights up at once. */
function warm(back) {
  for (const p of PARTS) if (p.back === back) new Image().src = lampSrc(p.id);
}
const whenIdle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 600));

/** The part under (or nearest to) a finger. Small parts can be hit from a little outside. */
function partAt(x, y, back) {
  let best = null;
  for (const p of PARTS) {
    if (p.back !== back) continue;
    const [px, py, w, h] = p.box;
    const out = Math.hypot(Math.max(px - x, 0, x - px - w), Math.max(py - y, 0, y - py - h));
    const off = Math.hypot((x - px - w / 2) / w, (y - py - h / 2) / h);
    if (out <= 26 && (!best || out < best.out - 0.01 || (Math.abs(out - best.out) <= 0.01 && off < best.off))) best = { id: p.id, out, off };
  }
  return best && best.id;
}

/**
 * The lantern on its cushion.
 * lamps   [{ part, feel, level, beat, pace }]
 * all     the whole body lit: 0 to 1
 * shade   how dark the room is: 0 to 1
 * onTap   (part) when a part is touched; without it the lantern is only a picture
 * onSide  ({ back, turning }) when it is turned round
 */
export function Lantern({ lamps, all = 0, allPace = 900, shade = 0.14, label, onTap, side, onSide, still = false }) {
  const spin = useRef(null);
  const deg = useRef(side.back ? 180 : 0);
  const way = useRef(1);
  const frame = useRef(0);
  const grab = useRef(null);
  const moved = useRef(false);
  const shown = useFading(lamps);

  useEffect(() => {
    warm(false);
    whenIdle(() => {
      loadFrames();
      warm(true);
    });
    return () => cancelAnimationFrame(frame.current);
  }, []);

  const show = (to, w) => {
    deg.current = to;
    way.current = w;
    const turning = to > 0 && to < 180;
    const canvas = spin.current;
    const im = frames && frames[Math.max(0, Math.min(FRAMES - 1, Math.round(to / 12)))];
    const drawn = turning && im && im.complete && im.naturalWidth;
    if (canvas) {
      if (drawn) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
        canvas.style.transform = w < 0 ? 'scaleX(-1)' : '';
      }
      if (drawn || !turning) canvas.style.opacity = turning ? 1 : 0;
    }
    const back = to >= 90;
    if (back !== side.back || turning !== side.turning) onSide({ back, turning });
  };
  // The animation outlives a render, so it always calls the latest version.
  const latest = useRef(show);
  latest.current = show;

  const swing = (to, w) => {
    cancelAnimationFrame(frame.current);
    const from = deg.current;
    const begun = performance.now();
    const long = 260 + 5.4 * Math.abs(to - from);
    const step = (now) => {
      const t = stillness() ? 1 : Math.min(1, (now - begun) / long);
      const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
      latest.current(t === 1 ? to : from + (to - from) * e, w);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };
  // Someone pressed "back" or "front": turn until the lantern faces that way.
  useEffect(() => {
    if (side.ask === undefined || side.ask === null) return;
    swing(side.ask ? 180 : 0, side.ask ? 1 : -1);
  }, [side.asked]);

  const down = (e) => {
    moved.current = false;
    if (still || (e.pointerType === 'mouse' && e.button !== 0)) return;
    grab.current = { x: e.clientX, y: e.clientY, back: deg.current >= 90, on: false };
  };
  const move = (e) => {
    const g = grab.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    if (!g.on) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return;
      g.on = true;
      moved.current = true;
      cancelAnimationFrame(frame.current);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* the finger is already gone */
      }
    }
    const far = Math.min(180, Math.abs(dx) * 0.72);
    show(g.back ? 180 - far : far, dx >= 0 === g.back ? -1 : 1);
  };
  const up = () => {
    const g = grab.current;
    grab.current = null;
    if (!g || !g.on) return;
    swing(g.back ? (deg.current < 132 ? 0 : 180) : deg.current > 48 ? 180 : 0, way.current);
    setTimeout(() => {
      moved.current = false;
    }, 60);
  };
  const tap = (e) => {
    if (moved.current || side.turning || !onTap) return;
    const button = e.target.closest('[data-part]');
    if (e.detail === 0) {
      // A keyboard or a screen reader pressed the button itself.
      if (button) onTap(button.dataset.part);
      return;
    }
    const box = e.currentTarget.querySelector('.pic').getBoundingClientRect();
    const u = box.width / 390;
    const id = partAt((e.clientX - box.left) / u, (e.clientY - box.top) / u, side.back);
    if (id) onTap(id);
  };

  const face = side.back ? 'back' : 'front';
  const lit = useMemo(() => new Set(lamps.filter((l) => l.level >= 0.5).map((l) => l.part)), [lamps]);
  return html`<div class="lantern" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onClick=${tap}>
    <div class="scene" aria-hidden="true">
      <div class="room"></div>
      <div class="pic">
        <img class=${`fill side ${side.back ? '' : 'on'}`} src=${img('front/base')} alt="" draggable=${false} />
        <img class=${`fill side ${side.back ? 'on' : ''}`} src=${img('back/base')} alt="" draggable=${false} />
      </div>
      <div class="shade" style=${{ opacity: shade }}></div>
      <div class="pic lights">
        <img class="fill all" src=${img(`${face}/all`)} alt="" style=${{ opacity: all, transitionDuration: `${allPace}ms` }} draggable=${false} />
        ${shown.filter((l) => PART[l.part].back === side.back).map((l) => html`<${Lamp} key=${l.part} ...${l} />`)}
      </div>
      <canvas ref=${spin} class="pic spin" width="585" height="1266"></canvas>
    </div>
    ${onTap && !side.turning
      ? html`<div class="pic parts" role="group" aria-label=${label}>
          ${PARTS.filter((p) => p.back === side.back).map(
            (p) => html`<button key=${p.id} type="button" data-part=${p.id} aria-pressed=${lit.has(p.id) ? 'true' : 'false'} aria-label=${p.name}
              style=${{ left: `${p.box[0] / 3.9}%`, top: `${p.box[1] / 8.44}%`, width: `${p.box[2] / 3.9}%`, height: `${p.box[3] / 8.44}%` }}></button>`,
          )}
        </div>`
      : html`<div class="pic parts" role="img" aria-label=${label}></div>`}
  </div>`;
}

/** A still lantern for the other screens: `parts` is { part: strength }. */
export function Still({ back = false, parts = {}, label = '', small = false, dim = 0 }) {
  const src = (name) => (small ? img(`mini/${back ? 'back' : 'front'}-${name}`) : img(`${back ? 'back' : 'front'}/${name}`));
  return html`<div class=${`still ${small ? 'mini' : ''}`}>
    <img class="fill" src=${src('base')} alt=${label} draggable=${false} />
    ${dim > 0 && html`<div class="fill dim" style=${{ opacity: dim }}></div>`}
    ${PARTS.filter((p) => p.back === back && parts[p.id] > 0).map(
      (p) => html`<img key=${p.id} class="fill lamp" src=${src(p.id)} alt="" style=${{ opacity: parts[p.id] }} draggable=${false} />`,
    )}
  </div>`;
}
