// Making and reading QR codes.

import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { qrcode } from './vendor/qrcode.js';
import { Icon } from './ui.js';

qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];

/** The dark squares as one SVG path, with the number of squares along a side. */
export function qrPath(text, level = 'M') {
  const code = qrcode(0, level);
  code.addData(text, /^[0-9A-Z $%*+\-./:]+$/.test(text) ? 'Alphanumeric' : 'Byte');
  code.make();
  const n = code.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!code.isDark(y, x)) continue;
      let w = 1;
      while (x + w < n && code.isDark(y, x + w)) w += 1;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  }
  return { n, d };
}

/** Four white squares on every side belong to the code: readers need them. */
export function Qr({ text, label, level }) {
  const { n, d } = qrPath(text, level);
  return html`<svg class="qr" viewBox=${`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label=${label} shape-rendering="crispEdges"><rect x="-4" y="-4" width=${n + 8} height=${n + 8} fill="#FFFFFF" /><path d=${d} fill="#0C1D45" /></svg>`;
}

let detector = null;
async function withBrowser(source) {
  if (!('BarcodeDetector' in window)) return null;
  try {
    detector = detector || new window.BarcodeDetector({ formats: ['qr_code'] });
    const hits = await detector.detect(source);
    return hits.length ? hits[0].rawValue : null;
  } catch {
    return null;
  }
}

const pad = document.createElement('canvas');
async function withLibrary(source, w, h, size, inversionAttempts) {
  const { default: jsQR } = await import('./vendor/jsqr.js');
  const k = Math.min(1, size / Math.max(w, h));
  pad.width = Math.round(w * k);
  pad.height = Math.round(h * k);
  const ctx = pad.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pad.width, pad.height);
  ctx.drawImage(source, 0, 0, pad.width, pad.height);
  const hit = jsQR(ctx.getImageData(0, 0, pad.width, pad.height).data, pad.width, pad.height, { inversionAttempts });
  return hit ? hit.data : null;
}

/** The text of a QR code in a photo, or null. */
export async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const found = await withBrowser(im);
    if (found) return found;
    for (const size of [1000, 1600, 600, 400]) {
      const text = await withLibrary(im, im.naturalWidth, im.naturalHeight, size, 'attemptBoth');
      if (text) return text;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const CAMERA_KEY = 'karada-no-akari:camera';

/**
 * The camera, looking for a code. `onText` returns false when the code is not one of ours.
 * With `choose`, a computer with several cameras can change between them.
 */
export function Camera({ onText, choose = false, children }) {
  const video = useRef(null);
  const [state, setState] = useState('asking');
  const [mirror, setMirror] = useState(false);
  const [ids, setIds] = useState([]);
  const [id, setId] = useState(() => {
    try {
      return choose ? localStorage.getItem(CAMERA_KEY) : null;
    } catch {
      return null;
    }
  });
  const say = useRef(onText);
  say.current = onText;
  useEffect(() => {
    let over = false;
    let stream = null;
    let timer = 0;
    const look = async () => {
      const v = video.current;
      if (over || !v) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const text = (await withBrowser(v)) || (await withLibrary(v, v.videoWidth, v.videoHeight, 720, 'dontInvert').catch(() => null));
        if (over) return;
        if (text && say.current(text) !== false) return;
      }
      timer = setTimeout(look, 160);
    };
    const open = (which) => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...which, width: { ideal: 1280 }, height: { ideal: 960 } } });
    (async () => {
      try {
        // The camera chosen last time may have been unplugged since.
        stream = await (id ? open({ deviceId: { exact: id } }).catch(() => open({ facingMode: 'environment' })) : open({ facingMode: 'environment' }));
        if (over) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = stream.getVideoTracks()[0];
        setMirror(track.getSettings().facingMode !== 'environment');
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
        setState('on');
        if (choose) {
          const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.deviceId);
          const now = track.getSettings().deviceId;
          if (!over) setIds(all.length > 1 ? [...all.slice(all.indexOf(now) + 1), ...all.slice(0, all.indexOf(now) + 1)] : []);
        }
        look();
      } catch {
        if (!over) setState('off');
      }
    })();
    return () => {
      over = true;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [id]);
  const change = () => {
    setState('asking');
    setId(ids[0]);
    try {
      localStorage.setItem(CAMERA_KEY, ids[0]);
    } catch {
      /* it will ask again next time */
    }
  };
  return html`<div class=${`camera ${state}`}>
    <video ref=${video} class=${mirror ? 'mirror' : ''} playsinline muted aria-label="カメラにうつっているもの"></video>
    ${state === 'off' ? html`<p>カメラが、使えません。</p>` : children}
    ${ids.length > 0 && html`<button type="button" class="pill" onClick=${change}><${Icon} name="turn" size=${22} />カメラをかえる</button>`}
  </div>`;
}

export const PhotoButton = ({ onText, onMiss, children, className = 'btn ghost' }) => html`<label class=${`${className} file`}><input type="file" accept="image/*" onChange=${async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const text = await readPhoto(file);
  if (!text || onText(text) === false) onMiss();
}} />${children}</label>`;
