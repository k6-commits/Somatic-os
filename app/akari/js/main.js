// App shell: the record, the clock, and moving between screens.

import { html, render, useCallback, useEffect, useErrorBoundary, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { STORAGE_KEY, load, save } from './store.js';
import { dayKey } from './dates.js';
import { sampleData } from './sample.js';
import { Start } from './screens/start.js';
import { Touch } from './screens/touch.js';
import { Sleep } from './screens/sleep.js';
import { Day, Fourteen } from './screens/days.js';
import { Tell } from './screens/tell.js';
import { Code, Paper, Show } from './screens/doctor.js';
import { After, Word } from './screens/after.js';
import { Bed } from './screens/bed.js';
import { Call, More, Thanks } from './screens/more.js';

const SCREENS = { Start, Touch, Hand: Touch, Sleep, Fourteen, Day, Tell, Show, Code, Paper, After, Word, Bed, Call, More, Thanks };
// The colour around each screen: behind the notch, and when the page is pulled past its end.
const TONE = { Start: 'deep', Touch: 'deep', Hand: 'deep', Sleep: 'deep', Bed: 'deep', Show: 'white', Code: 'white', Paper: 'white' };
const COLOR = { deep: '#010719', white: '#FFFFFF', night: '#0C1D45' };
// Screens that wait for someone: a night, or a waiting room. They stay open however long that takes.
const STAY = new Set(['Bed', 'Tell', 'Show', 'Code', 'Paper']);
const RESET_AFTER_MS = 30 * 60 * 1000;

/** localStorage, or an in-memory stand-in when the browser blocks it. */
function openStorage() {
  try {
    const s = window.localStorage;
    s.getItem(STORAGE_KEY);
    return s;
  } catch {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), blocked: true };
  }
}

const storage = openStorage();
const initial = storage.blocked ? { data: load(storage).data, error: 'unavailable' } : load(storage);
const LOAD_NOTICE = {
  broken: '前の記録を読めませんでした。読めなかった記録は、別にのこしてあります。',
  unavailable: 'このブラウザでは、記録をのこせません。プライベートモードをやめて、開きなおしてください。',
};

function App() {
  const [data, setData] = useState(initial.data);
  const [sample, setSample] = useState(null);
  const [notice, setNotice] = useState(LOAD_NOTICE[initial.error] || '');
  const [now, setNow] = useState(() => new Date());
  const [stack, setStack] = useState([]);
  const [held, setHeld] = useState(null); // the light being asked about, so that a call does not lose it
  const [error, resetError] = useErrorBoundary();
  const stackRef = useRef(stack);
  stackRef.current = stack;

  // Keep the clock current. After a long break, start again from the lantern.
  useEffect(() => {
    let hiddenAt = null;
    const id = setInterval(() => setNow(new Date()), 15000);
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      setNow(new Date());
      const s = stackRef.current;
      if (hiddenAt !== null && Date.now() - hiddenAt > RESET_AFTER_MS && s.length && !s.some((x) => STAY.has(x.name))) {
        setStack([]);
        setHeld(null);
      }
    };
    // Another tab of the same app has written something.
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY) setData(load(storage).data);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = useCallback((fn) => {
    const change = (prev) => {
      const next = fn(prev);
      return next || prev;
    };
    if (sample) {
      setSample(change);
      return;
    }
    setData((prev) => {
      const next = change(prev);
      if (next !== prev && !save(next, storage)) setNotice('のこせませんでした。スマホの空きを、たしかめてください。');
      return next;
    });
  }, [Boolean(sample)]);

  const nav = useMemo(
    () => ({
      go: (name, params = {}) => setStack((s) => [...s, { name, params }]),
      back: () => setStack((s) => s.slice(0, -1)),
      swap: (name, params = {}) => setStack((s) => [...s.slice(0, -1), { name, params }]),
      home: () => setStack([]),
    }),
    [],
  );

  // The phone's back gesture steps back inside the app instead of closing it.
  useEffect(() => {
    const onPop = () => {
      if (stackRef.current.length) setStack((s) => s.slice(0, -1));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    const guarded = Boolean(history.state && history.state.akari);
    if (stack.length > 0 && !guarded) history.pushState({ akari: true }, '');
    else if (stack.length === 0 && guarded) history.back();
  }, [stack.length]);

  const shown = sample || data;
  const root = shown.settings.startedAt ? 'Touch' : 'Start';
  const top = stack.length ? stack[stack.length - 1] : { name: root, params: {} };
  // Laying a hand on the lantern is the same lantern: it must not be drawn anew.
  const screenKey = top.name === 'Hand' ? `${stack.length - 1}:Touch` : `${stack.length}:${top.name}`;
  const tone = TONE[top.name] || 'night';

  useEffect(() => {
    document.documentElement.className = `${tone}${sample ? ' sample' : ''}`;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', COLOR[tone]);
  }, [tone, Boolean(sample)]);

  // Each new screen starts at the top, with its heading focused for screen readers.
  useEffect(() => {
    window.scrollTo(0, 0);
    const h = document.querySelector('#app h1');
    if (h) h.focus({ preventScroll: true });
  }, [screenKey]);

  if (error) {
    return html`<main class="page">
      <h1 class="title" tabindex="-1">うまく、ひらけませんでした。</h1>
      <p class="body">記録は、このスマホにのこっています。</p>
      <p class="small">${String((error && error.message) || error)}</p>
      <button type="button" class="btn" onClick=${() => { setStack([]); resetError(); }}>さいしょにもどる</button>
    </main>`;
  }

  const Screen = SCREENS[top.name] || Touch;
  const app = {
    data: shown,
    update,
    nav,
    now,
    today: dayKey(now),
    sample: Boolean(sample),
    openSample: () => {
      setStack([]);
      setHeld(null);
      setSample(sampleData(dayKey(new Date())));
    },
    closeSample: () => {
      setStack([]);
      setHeld(null);
      setSample(null);
    },
    replaceAll: (next) => {
      setSample(null);
      setData(next);
      if (!save(next, storage)) setNotice('のこせませんでした。スマホの空きを、たしかめてください。');
    },
    say: setNotice,
    held,
    setHeld,
  };

  return html`
    ${sample && top.name !== 'Bed' && html`<div class="sample-bar"><span>見本です。のこりません。</span><button type="button" class="plain" onClick=${app.closeSample}>おわる</button></div>`}
    ${notice && html`<div class="notice" role="alert"><span>${notice}</span><button type="button" class="plain" onClick=${() => setNotice('')}>とじる</button></div>`}
    <${Screen} key=${screenKey} app=${app} params=${top.params} hand=${top.name === 'Hand'} />
  `;
}

render(html`<${App} />`, document.getElementById('app'));

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || local)) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => reg.active && reg.active.postMessage('check'))
    .catch(() => {});
}
