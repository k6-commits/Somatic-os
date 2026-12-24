// In the consulting room: the screen to turn towards the doctor, the code to read, the page to hand over.

import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../vendor/preact-htm.js';
import { ASKS, PARTS } from '../parts.js';
import { compact } from '../dates.js';
import { finding, partDays, phrases, recordOf, second, strength, summary } from '../record.js';
import { addVisit, flipAsk } from '../store.js';
import { pack } from '../code.js';
import { drawSheet, sheetWords } from '../sheet.js';
import { Still } from '../figure.js';
import { Qr } from '../qr.js';
import { useAwake } from '../awake.js';
import { Icon } from '../ui.js';

const recordNow = (app) => ({ ...recordOf(app.data, app.today), sample: app.sample });
const BackRound = ({ onClick }) => html`<button type="button" class="btn thin round" aria-label="もどる" onClick=${onClick}><${Icon} name="back" /></button>`;

/** The sleep average with small units: 5時間26分 */
const Hours = ({ min }) => html`<b class="num">${Math.floor(min / 60)}<small>時間</small>${min % 60 ? html`${min % 60}<small>分</small>` : ''}</b>`;

export function Show({ app, params }) {
  const { data, update, nav, today } = app;
  const record = recordNow(app);
  const s = summary(record);
  const [turned, setTurned] = useState(false);
  const [shown, setShown] = useState(Boolean(params.shown));
  const page = useRef(null);
  const [fitted, setFitted] = useState('');
  useAwake();
  const days = partDays(record);
  const glow = Object.fromEntries(PARTS.map((p) => [p.id, days[p.id] ? 0.12 + 0.82 * strength(days[p.id], s.n) : 0]));
  const f = record.tell && s.groups.some((g) => g.id === record.tell.group) ? finding(record, record.tell.group) : null;
  const asks = turned ? ASKS.filter((a) => record.asks.includes(a.id)) : ASKS;

  // Turned round, the whole page has to be visible at once: the doctor will not scroll.
  useLayoutEffect(() => {
    if (!turned || !page.current) return undefined;
    const fit = () => {
      // The button to turn it back stands below, or beside it when the phone lies on its side.
      const beside = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
      const w = window.innerWidth - (beside ? 124 : 0);
      const h = window.innerHeight - (beside ? 0 : 76);
      const { offsetWidth: pw, offsetHeight: ph } = page.current;
      const scale = Math.min(1.5, (w - 24) / pw, (h - 16) / ph);
      setFitted(`translate(${(w - pw) / 2}px, ${(h - ph) / 2}px) rotate(180deg) scale(${scale})`);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [turned]);
  const flip = () => {
    window.scrollTo(0, 0);
    setTurned(!turned);
    setShown(true);
  };
  const over = () => {
    update((d) => addVisit(d, today));
    nav.home();
    nav.go('After');
  };

  return html`<main class=${`page paper show ${turned ? 'turned' : ''}`}>
    <div class="notch" aria-hidden="true"></div>
    <div class="turning" ref=${page} style=${{ transform: turned ? fitted : 'none' }}>
      <div class="words">
        <h1 tabindex="-1">うまく話せないので、<br />これを見てください。</h1>
        ${record.tell && html`<p class="say">${phrases(record.tell).map((p) => html`<span class="phrase">${p}</span>`)}</p>`}
        ${second(record) && html`<p class="also">${second(record)}</p>`}
      </div>
      <div class="body-days">
        <div class="twin">
          <figure><${Still} parts=${glow} label=${s.groups.length ? `まえから見た体。${s.groups.map((g) => g.name).join('、')}に灯がともった` : 'まえから見た体'} /><figcaption><span>右</span>まえ<span>左</span></figcaption></figure>
          <figure><${Still} back parts=${glow} label="うしろから見た体" /><figcaption><span>左</span>うしろ<span>右</span></figcaption></figure>
      </div>
      ${s.n > 0
        ? html`<p class="cap">この${s.n}日で、つらかった日${s.seen < s.n ? `（記録は${s.seen}日）` : ''}</p>
          <div class="tally">${s.groups.slice(0, 5).map((g, i) => html`<span key=${g.id} class=${i < 2 && g.n >= 4 ? 'big' : ''}>${g.name} <b>${g.n}</b><small>日</small></span>`)}</div>
          ${s.sleep.avg !== null && html`<div class="tally sleep"><span>ねむり（平均）</span><${Hours} min=${s.sleep.avg} /></div>`}
          ${f && ['short', 'less', 'more'].includes(f.kind) && html`<p class="found">${f.line}</p>`}`
        : html`<p class="cap">まだ、記録がありません。</p>`}
      </div>
      ${asks.length > 0 && html`<div class="wants"><p class="cap">きょう、聞きたいこと</p>
        <div class="asks">${asks.map((a) => html`<button key=${a.id} type="button" disabled=${turned} aria-pressed=${data.tell.asks.includes(a.id) ? 'true' : 'false'} onClick=${() => update((d) => flipAsk(d, a.id))}>${a.name}</button>`)}</div></div>`}
    </div>
    ${turned
      ? html`<button type="button" class="btn thin restore" onClick=${flip}>もどす</button>`
      : html`<div class="bar white">
          <div class="btns">
            <${BackRound} onClick=${nav.back} />
            <button type="button" class="btn thin" disabled=${!s.n} onClick=${() => nav.go('Paper')}>紙</button>
            <button type="button" class="btn thin" disabled=${!s.n} onClick=${() => nav.go('Code')}>QR</button>
            <button type="button" class="btn navy wide" onClick=${flip}>${shown ? 'もう一度' : '先生に向ける'}</button>
          </div>
          ${shown && html`<button type="button" class="btn thin over" onClick=${over}>診察が、おわった</button>`}
        </div>`}
  </main>`;
}

export function Code({ app }) {
  const { update, nav, today } = app;
  const record = recordNow(app);
  const [open, setOpen] = useState(false);
  useAwake();
  const link = new URL('./sensei/', document.baseURI).href;
  return html`<main class="page paper code">
    <div class="notch" aria-hidden="true"></div>
    <h1 tabindex="-1">${open ? html`先生の画面は、<br />ここからひらけます。` : html`この${record.days.length}日を、<br />読んでください。`}</h1>
    <div class="square-code">${open ? html`<${Qr} key="link" text=${link} label="先生の画面をひらくQRコード" />` : html`<${Qr} key="record" text=${pack(record)} label="記録が入ったQRコード" />`}</div>
    ${open
      ? html`<p class="body address">${link.replace(/^https?:\/\//, '')}</p><p class="body">パソコンでも、開けます。申しこみや、名前の入力は、いりません。</p>`
      : html`<p class="body"><b>名前は、入っていません。</b><br />つらかったところ、ねむった時間、えらんだ言葉だけです。先生の画面のカメラに、かざしてください。</p>
          <button type="button" class="plain center" onClick=${() => { update((d) => addVisit(d, today)); nav.go('Word', { key: today, then: 'After' }); }}>先生のひとことを、読む</button>`}
    <div class="bar white"><div class="btns">
      <${BackRound} onClick=${nav.back} />
      <button type="button" class="btn thin wide" onClick=${() => setOpen(!open)}>${open ? '記録のQRに、もどる' : '先生の画面が、まだのとき'}</button>
    </div></div>
  </main>`;
}

export function Paper({ app }) {
  const { data, nav, today } = app;
  const record = useMemo(() => recordNow(app), []);
  const [page, setPage] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    let url = null;
    let over = false;
    (async () => {
      const canvas = await drawSheet(record, data.settings);
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
      if (over || !blob) return;
      url = URL.createObjectURL(blob);
      setPage({ url, file: new File([blob], `karada-no-akari-${compact(today)}.png`, { type: 'image/png' }) });
    })().catch(() => setNote('紙を、つくれませんでした。もう一度、ひらいてください。'));
    return () => {
      over = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);
  const canSend = Boolean(page && navigator.canShare && navigator.canShare({ files: [page.file] }));
  const send = async () => {
    try {
      await navigator.share({ files: [page.file] });
    } catch (e) {
      if (e.name !== 'AbortError') setNote('送れませんでした。');
    }
  };
  return html`<main class="page paper sheet">
    <div class="notch" aria-hidden="true"></div>
    <h1 tabindex="-1">先生に渡す、1枚。</h1>
    <div class="leaf">${page ? html`<img class="print-sheet" src=${page.url} alt=${sheetWords(record)} />` : html`<p class="body center" role="status">${note || '紙を、つくっています。'}</p>`}</div>
    ${!data.settings.name && !app.sample && html`<button type="button" class="plain" onClick=${() => nav.go('More')}>名前と年齢を、のせる</button>`}
    <p class="small" role="status">${page ? note : ''}</p>
    <div class="bar white"><div class="btns">
      <${BackRound} onClick=${nav.back} />
      ${page && (canSend ? html`<button type="button" class="btn thin" onClick=${send}>送る・保存</button>` : html`<a class="btn thin" href=${page.url} download=${page.file.name}>保存する</a>`)}
      <button type="button" class="btn navy" disabled=${!page} onClick=${() => window.print()}>印刷する</button>
    </div></div>
  </main>`;
}
