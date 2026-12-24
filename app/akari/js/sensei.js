// The doctor's side: one page for the clinic's computer. It reads the code on a patient's phone and
// lays the fourteen days out on one screen. Nothing is sent and nothing is saved: it is forgotten
// when the page is closed, and after half an hour without a touch.

import { html, render, useCallback, useEffect, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { ASKS, FEEL, PARTS, RESULTS, isBackGroup, nameOf } from './parts.js';
import { dayKey, parseKey, sleepClock } from './dates.js';
import { chartLines, finding, partDays, phrases, recordOf, second, strength, summary, testNames } from './record.js';
import { FROM_DOCTOR, looksLikeRecord, pack, unpack } from './code.js';
import { sampleData } from './sample.js';
import { drawSheet } from './sheet.js';
import { img } from './figure.js';
import { Camera, PhotoButton, Qr } from './qr.js';
import { Icon } from './ui.js';

const FORGET_AFTER_MS = 30 * 60 * 1000;
const SAYS = ['ねむった時間も、つけてみてください。', 'つぎも、この記録を見せてください。', 'つらい日は、先に電話をください。'];
const SAY_MAX = 80;

function App() {
  const [record, setRecord] = useState(null);
  const [note, setNote] = useState('');

  const read = useCallback((source) => {
    const text = String(source || '').trim();
    if (!looksLikeRecord(text)) {
      if (text.startsWith(FROM_DOCTOR)) setNote('これは、先生のひとことのQRコードです。');
      else if (/^https?:/.test(text)) setNote('患者さんの画面で、「記録のQRに、もどる」をおしてもらってください。');
      else setNote('からだのあかりの記録では、ないようです。');
      return false;
    }
    try {
      setRecord(unpack(text));
      setNote('');
      window.scrollTo(0, 0);
      return true;
    } catch (e) {
      setNote(e.message === 'version' ? '新しい版の記録です。この画面を、開きなおしてください。' : '読み取れませんでした。もう一度、うつしてください。');
      return false;
    }
  }, []);
  const forget = useCallback(() => {
    setRecord(null);
    setNote('');
    window.scrollTo(0, 0);
  }, []);

  // A hand-held barcode reader types the code and presses Enter. A pasted code works too.
  useEffect(() => {
    let typed = '';
    let last = 0;
    const onKey = (e) => {
      if (e.target.closest('input, textarea')) return;
      const now = Date.now();
      if (now - last > 1500) typed = '';
      last = now;
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) typed += e.key;
      else if (e.key === 'Enter' && looksLikeRecord(typed)) {
        e.preventDefault();
        read(typed);
        typed = '';
      }
    };
    const onPaste = (e) => {
      if (e.target.closest && e.target.closest('input, textarea')) return;
      const text = e.clipboardData && e.clipboardData.getData('text');
      if (looksLikeRecord(text)) read(text);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('paste', onPaste);
    };
  }, []);

  // Forget the record when nobody is there, and when the browser brings a closed page back.
  useEffect(() => {
    if (!record) return undefined;
    let timer = 0;
    const stay = () => {
      clearTimeout(timer);
      timer = setTimeout(forget, FORGET_AFTER_MS);
    };
    const onShow = (e) => e.persisted && forget();
    stay();
    ['pointerdown', 'keydown', 'scroll'].forEach((n) => window.addEventListener(n, stay, { passive: true }));
    window.addEventListener('pageshow', onShow);
    return () => {
      clearTimeout(timer);
      ['pointerdown', 'keydown', 'scroll'].forEach((n) => window.removeEventListener(n, stay));
      window.removeEventListener('pageshow', onShow);
    };
  }, [record]);

  useEffect(() => {
    const h = document.querySelector('#app h1');
    if (h) h.focus({ preventScroll: true });
  }, [Boolean(record)]);

  const showSample = () => {
    const today = dayKey(new Date());
    read(pack({ ...recordOf(sampleData(today), today), sample: true }));
  };
  return record ? html`<${Record} record=${record} onClose=${forget} />` : html`<${Waiting} read=${read} note=${note} setNote=${setNote} showSample=${showSample} />`;
}

function Waiting({ read, note, setNote, showSample }) {
  const [on, setOn] = useState(false);
  const [typed, setTyped] = useState('');
  // Once the browser has been told yes, the camera is ready as soon as the page opens.
  useEffect(() => {
    if (!navigator.permissions) return;
    navigator.permissions.query({ name: 'camera' }).then((p) => p.state === 'granted' && setOn(true), () => {});
  }, []);
  return html`<main class="waiting">
    <div class="say">
      <p class="brand">からだのあかり　先生の画面</p>
      <h1 tabindex="-1">患者さんの画面を、<br />カメラに。</h1>
      <p>読み取った記録は、この画面の中だけ。<br />閉じると、消えます。名前は、入っていません。</p>
      <p class="note" role="status">${note}</p>
      <div class="ways">
        ${on
          ? html`<button type="button" class="btn thin" onClick=${() => setOn(false)}>カメラを、とめる</button>`
          : html`<button type="button" class="btn navy" onClick=${() => { setNote(''); setOn(true); }}><${Icon} name="camera" />カメラを使う</button>`}
        <button type="button" class="btn thin" onClick=${showSample}>見本を、読み取る</button>
      </div>
      <details>
        <summary>カメラがないとき</summary>
        <form onSubmit=${(e) => { e.preventDefault(); read(typed); }}>
          <label>バーコードリーダーで読むか、文字を貼りつけてください。
            <input type="text" value=${typed} onInput=${(e) => setTyped(e.target.value)} autocomplete="off" autocapitalize="characters" spellcheck=${false} placeholder="KA1…" /></label>
          <div class="ways"><button type="submit" class="btn thin">読み取る</button><${PhotoButton} className="btn thin" onText=${read} onMiss=${() => setNote('写真の中に、QRコードが見つかりませんでした。')}>写真から、読む<//></div>
        </form>
      </details>
    </div>
    <div class="window">
      ${on
        ? html`<${Camera} choose onText=${read}><div class="aim" aria-hidden="true"></div><p class="aim-words">QRコードを、四角の中に</p><//>`
        : html`<button type="button" class="desk" aria-label="カメラを使う" onClick=${() => { setNote(''); setOn(true); }}><img src=${img('desk')} alt="" /><${Phone} /></button>`}
    </div>
  </main>`;
}

/** What the patient's phone will look like. */
function Phone() {
  const code = useMemo(() => {
    const today = dayKey(new Date());
    return pack({ ...recordOf(sampleData(today), today), sample: true });
  }, []);
  return html`<span class="phone"><b>この14日を、<br />読んでください。</b><${Qr} text=${code} label="" /><small>名前は、入っていません</small></span>`;
}

function Figure({ record, back, groups }) {
  const days = partDays(record);
  const n = summary(record).n;
  const main = groups.find((g) => isBackGroup(g.id) === back);
  return html`<figure>
    <div class="body" role="img" aria-label=${`${back ? 'うしろ' : 'まえ'}から見た体。${main ? `いちばん多いのは${main.name}で、${main.n}日` : '灯は、ともっていない'}`}>
      <img src=${img(`paper/side-${back ? 'back' : 'front'}`)} alt="" />
      ${PARTS.filter((p) => p.back === back && days[p.id]).map((p) => html`<img key=${p.id} class="ink" src=${img(`paper/${p.id}`)} alt="" style=${{ opacity: strength(days[p.id], n) }} />`)}
    </div>
    <p class="sides" aria-hidden="true"><span>${back ? '左' : '右'}</span>${back ? 'うしろ' : 'まえ'}<span>${back ? '右' : '左'}</span></p>
    <figcaption>${main ? html`${main.name} <b>${main.n}</b><small>日</small>` : ''}</figcaption>
  </figure>`;
}

function Record({ record, onClose }) {
  const [side, setSide] = useState('');
  const [sheet, setSheet] = useState(null);
  const s = summary(record);
  const main = record.tell && s.groups.some((g) => g.id === record.tell.group) ? record.tell.group : s.groups.length ? s.groups[0].id : null;
  const f = main ? finding(record, main) : null;
  const hot = main ? s.groups.find((g) => g.id === main).on : [];
  const felt = s.groups.filter((g) => g.feel).slice(0, 6);
  const tests = testNames(record);

  const print = async () => {
    setSide('');
    const canvas = await drawSheet(record, { blank: true });
    canvas.toBlob((blob) => setSheet(URL.createObjectURL(blob)), 'image/png');
  };
  // Print once the page is really on the screen, then drop it.
  const ready = () => {
    window.print();
    setTimeout(() => {
      URL.revokeObjectURL(sheet);
      setSheet(null);
    }, 1000);
  };

  return html`<main class="record">
    <header>
      <p>${s.span}、${s.n}日間の記録${s.seen < s.n ? `（うち、記録は${s.seen}日）` : ''}</p>
      <div class="ways">
        <button type="button" class="btn thin" onClick=${print}>紙で出す</button>
        <button type="button" class="btn thin" onClick=${() => setSide('reply')}>ひとことを、返す</button>
        <button type="button" class="btn navy" onClick=${() => setSide('copy')}>カルテに写す</button>
      </div>
    </header>
    <h1 tabindex="-1">${record.tell ? phrases(record.tell).map((p) => html`<span class="phrase">${p}</span>`) : `この${s.n}日の記録です。`}</h1>
    ${second(record) && html`<p class="also">${second(record)}</p>`}

    <div class="twofold">
      <div class="figures"><${Figure} record=${record} groups=${s.groups} back=${false} /><${Figure} record=${record} groups=${s.groups} back=${true} /></div>
      <div class="days">
        <h2>${f ? f.line : 'つらかったところの記録は、ありません。'}</h2>
        <div class="scroll">
          <table style=${s.n < 8 ? { minWidth: 0, maxWidth: `${120 + s.n * 64}px` } : {}}>
            <thead><tr><td></td>${s.cols.map((c, i) => html`<th key=${c.key} scope="col">${i > 0 && c.day === 1 ? `${parseKey(c.key).getMonth() + 1}/1` : c.day}<small>${c.weekday}</small></th>`)}<td></td></tr></thead>
            <tbody>
              <tr class="sleep"><th scope="row">睡眠</th>
                ${s.cols.map((c, i) => html`<td key=${c.key} class=${hot[i] ? 'hot' : ''}>${c.sleep !== null ? html`<i style=${{ height: `${Math.max(2, Math.min(72, c.sleep * 0.15))}px` }}></i><span>${sleepClock(c.sleep)}</span>` : '–'}</td>`)}
                <td>${s.sleep.avg !== null ? html`平均<b>${sleepClock(s.sleep.avg)}</b>` : ''}</td></tr>
              ${s.groups.map((g) => html`<tr key=${g.id}><th scope="row">${g.name}</th>
                ${g.on.map((on, i) => html`<td key=${i} class=${hot[i] ? 'hot' : ''}>${on ? html`<span class="dot"><span class="sr-only">つらかった</span></span>` : ''}</td>`)}
                <td class=${g.n > 5 ? 'many' : ''}>${g.n}日</td></tr>`)}
            </tbody>
          </table>
        </div>
        <p class="key">赤い丸が、つらかった日。睡眠は、前の晩にねむれた時間（時間:分）${s.seen < s.n || s.sleep.n < s.n ? '。「–」は、記録のない日' : ''}。</p>
      </div>
    </div>

    <div class="threefold">
      <section><h2>きょう、聞きたいこと</h2>
        ${record.asks.length ? html`<ul class="strong">${ASKS.filter((a) => record.asks.includes(a.id)).map((a) => html`<li key=${a.id}>${a.name}</li>`)}</ul>` : html`<p>えらんでいません</p>`}</section>
      <section><h2>これまでの検査</h2>
        <p>${tests.join('・') || (record.result ? '' : 'えらんでいません')}</p>${record.result && html`<p class="strong">${nameOf(RESULTS, record.result)}</p>`}</section>
      <section><h2>どんな感じか</h2>
        ${felt.length ? html`<p>${felt.map((g) => html`<span class="phrase" key=${g.id}>${g.name}は「${FEEL[g.feel].name}」　</span>`)}</p>` : html`<p>えらんでいません</p>`}
        ${s.nights > 0 && html`<p class="strong">夜10時から朝5時までにつらかった日は、${s.nights}日</p>`}</section>
    </div>

    <footer>
      <p>本人の記録をまとめたもので、診断ではありません。${record.sample ? '見本です。人物と記録は、架空です。' : '30分さわらないと、自動で消えます。'}</p>
      <button type="button" class="plain" onClick=${onClose}>閉じて、消す</button>
    </footer>
    ${side === 'copy' && html`<${Copy} lines=${chartLines(record)} onClose=${() => setSide('')} />`}
    ${side === 'reply' && html`<${Reply} onClose=${() => setSide('')} />`}
    ${sheet && html`<img class="print-sheet" src=${sheet} alt="" onLoad=${ready} />`}
  </main>`;
}

/** A panel at the side of the record. Escape closes it, and the record behind it stays readable. */
function Side({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    ref.current.querySelector('h2').focus({ preventScroll: true });
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before && before.focus) before.focus({ preventScroll: true });
    };
  }, []);
  return html`<aside ref=${ref} class="panel" role="dialog" aria-label=${title}>
    <button type="button" class="square" aria-label="とじる" onClick=${onClose}><${Icon} name="close" /></button>
    <h2 tabindex="-1" aria-live="polite">${title}</h2>
    ${children}
  </aside>`;
}

/** Older clinic browsers have no clipboard for pages; there the text is selected and copied the old way. */
async function copyText(text, box) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const range = document.createRange();
      range.selectNodeContents(box);
      const picked = window.getSelection();
      picked.removeAllRanges();
      picked.addRange(range);
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

function Copy({ lines, onClose }) {
  const box = useRef(null);
  const [done, setDone] = useState(null);
  useEffect(() => {
    copyText(lines.join('\n'), box.current).then(setDone);
  }, []);
  return html`<${Side} title=${done === null ? 'カルテに写す' : done ? '写しました' : 'この文を、選んで写す'} onClose=${onClose}>
    <p class="strong">${done === false ? '下の文をなぞって選び、カルテに貼ってください。' : 'カルテに、そのまま貼ってください。'}</p>
    <div class="slip" ref=${box}>${lines.map((l) => html`<p key=${l}>${l}</p>`)}</div>
    <p class="strong">言葉は、患者さんのまま。病名は、書きません。</p>
  <//>`;
}

function Reply({ onClose }) {
  const [picked, setPicked] = useState(0);
  const [own, setOwn] = useState('');
  const text = picked === 'own' ? own.trim() : SAYS[picked];
  return html`<${Side} title="ひとことを、返す" onClose=${onClose}>
    <div class="says" role="group" aria-label="返す言葉">
      ${SAYS.map((t, i) => html`<button key=${t} type="button" aria-pressed=${picked === i ? 'true' : 'false'} onClick=${() => setPicked(i)}>${t}</button>`)}
      <button type="button" aria-pressed=${picked === 'own' ? 'true' : 'false'} onClick=${() => setPicked('own')}>自分の言葉で、書く</button>
    </div>
    ${picked === 'own' && html`<label><span class="sr-only">返す言葉</span><textarea rows="2" maxlength=${SAY_MAX} value=${own} onInput=${(e) => setOwn(e.target.value)} placeholder="${SAY_MAX}文字まで"></textarea></label>`}
    <div class="slip center">
      ${text ? html`<${Qr} text=${FROM_DOCTOR + text} label=${`「${text}」が入ったQRコード`} />` : html`<div class="empty"></div>`}
      <p class="strong">患者さんの電話で、読み取ってもらいます。</p>
      <p>電話のQRの画面で「先生のひとことを、読む」をおします。</p>
    </div>
  <//>`;
}

render(html`<${App} />`, document.getElementById('app'));
