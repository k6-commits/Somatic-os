// Small pieces shared by the screens.

import { html } from './vendor/preact-htm.js';

const PATHS = {
  back: ['M14.5 5 7.5 12 14.5 19'],
  next: ['M9.500 5 16.500 12 9.500 19'],
  close: ['M5.5 5.5 18.5 18.5M18.5 5.5 5.5 18.5'],
  turn: ['M8 15.700C5.200 15 3.300 13.600 3.300 12c0-2.500 3.900-4.500 8.700-4.500s8.700 2 8.700 4.500-3.900 4.500-8.700 4.500h-.6M14 13.500l-3 3 3 3'],
  voice: ['M4.500 9.500v5h3.300l4.700 3.900V5.600L7.800 9.500zM15.800 9.200c1.500 1.500 1.500 4.100 0 5.600M18.300 6.700c2.900 2.900 2.900 7.700 0 10.600'],
  moon: ['M19.800 14.300A8.200 8.200 0 1 1 9.700 4.200a6.600 6.600 0 0 0 10.100 10.100z'],
  days: ['M5 5.500h.01M12 5.500h.01M19 5.500h.01M5 12h.01M12 12h.01M19 12h.01M5 18.500h.01M12 18.500h.01M19 18.500h.01'],
  doctor: ['M6 3.500h12a1.500 1.500 0 0 1 1.500 1.500v14a1.500 1.500 0 0 1-1.500 1.500H6A1.500 1.500 0 0 1 4.500 19V5A1.500 1.500 0 0 1 6 3.500zM8.500 8.500h7M8.500 12h7M8.500 15.500h4'],
  bed: ['M3 19v-6.500a1.500 1.500 0 0 1 1.500-1.500h15a1.500 1.500 0 0 1 1.500 1.500V19M3 16.500h18M5.500 11V7A1.500 1.500 0 0 1 7 5.500h10A1.500 1.500 0 0 1 18.500 7v4M8.500 11V9.500h7V11'],
  more: ['M5.500 12h.01M12 12h.01M18.500 12h.01'],
  phone: ['M6.500 3.800h2.700l1.500 4.100-2 1.500a11.500 11.500 0 0 0 5.900 5.900l1.500-2 4.100 1.500v2.700a2 2 0 0 1-2.200 2C10.800 18.900 5.100 13.200 4.500 6a2 2 0 0 1 2-2.200z'],
  check: ['M5 12.500 10 17.500 19.500 7'],
  share: ['M12 3.500v11M8 7.200l4-3.700 4 3.700M7.500 10.500H6A1.500 1.500 0 0 0 4.500 12v7A1.500 1.500 0 0 0 6 20.500h12a1.500 1.500 0 0 0 1.500-1.500v-7a1.500 1.500 0 0 0-1.500-1.500h-1.500'],
  camera: ['M4.500 8h3l1.600-2.500h5.800L16.500 8h3A1.500 1.500 0 0 1 21 9.500v8a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500v-8A1.500 1.500 0 0 1 4.500 8zM12 16.200a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400z'],
};
const DOTS = new Set(['days', 'more']);

export const Icon = ({ name, size = 26 }) => html`<svg viewBox="0 0 24 24" width=${size} height=${size} aria-hidden="true" class="icon">
  ${PATHS[name].map((d) => html`<path d=${d} fill="none" stroke="currentColor" stroke-width=${DOTS.has(name) ? 3.4 : 2} stroke-linecap="round" stroke-linejoin="round" />`)}
</svg>`;

export const BackButton = ({ onClick, label = 'もどる' }) => html`<button type="button" class="square" aria-label=${label} onClick=${onClick}><${Icon} name="back" /></button>`;

export const CallButton = ({ nav }) => html`<button type="button" class="pill" onClick=${() => nav.go('Call')}>人と話す</button>`;

/** The row at the top of every dark screen: a way back, a few words, and a person to talk to. */
export const Top = ({ app, title, left, call = true }) => html`<div class="top">
  ${left || html`<${BackButton} onClick=${app.nav.back} />`}
  ${title && html`<p class="top-title">${title}</p>`}
  ${call && html`<${CallButton} nav=${app.nav} />`}
</div>`;

export const Chips = ({ list, value, onPick, label, wrap = false }) => html`<div class=${`chips ${wrap ? 'wrap' : ''}`} role="group" aria-label=${label}>
  ${list.map((c) => html`<button key=${c.id} type="button" class="chip" aria-pressed=${(Array.isArray(value) ? value.includes(c.id) : value === c.id) ? 'true' : 'false'} onClick=${() => onPick(c.id)}>${c.name}</button>`)}
</div>`;

/** A heading that shrinks a little instead of breaking a short question in two. */
export const Ask = ({ children, long = String(children).length }) => html`<h1 class="ask" tabindex="-1" style=${{ '--n': Math.max(1, long) }}>${children}</h1>`;

export const buzz = (ms = 12) => {
  if (navigator.vibrate) navigator.vibrate(ms);
};
