// Someone to talk to, and the few settings there are.

import { html, useEffect, useState } from '../vendor/preact-htm.js';
import { emptyData, exportText, parseImport, updateSettings } from '../store.js';
import { compact } from '../dates.js';
import { Still } from '../figure.js';
import { Top } from '../ui.js';
import { VERSION } from '../version.js';
import { canInstall, install, needsHomeScreen, onInstallable } from '../home.js';

/** Free, 24 hours a day. Numbers checked on 2026-11-08. */
const LINES = [
  { name: 'よりそいホットライン', tel: '0120-279-338' },
  { name: '#いのちSOS', tel: '0120-061-338' },
];
const digits = (tel) => tel.replace(/[^\d+#*]/g, '');

export function Call({ app }) {
  const { trusted } = app.data.settings;
  return html`<main class="page has-hero call">
    <div class="hero" aria-hidden="true"><${Still} parts=${{ throat: 1 }} dim=${0.3} /></div>
    <${Top} app=${app} call=${false} />
    <h1 class="title" tabindex="-1">声だけ、<br />出せれば大丈夫。</h1>
    <p class="body">「つらいです」の、ひと言で通じます。</p>
    <div class="lines">
      ${trusted.tel && html`<a class="line" href=${`tel:${digits(trusted.tel)}`}><b class="own">${trusted.name || '話せる人'}</b><span>${trusted.tel}</span></a>`}
      ${LINES.map((l) => html`<a key=${l.tel} class="line" href=${`tel:${digits(l.tel)}`}><b>${l.name}</b><span>${l.tel}</span></a>`)}
    </div>
    <p class="small center">どちらも24時間・無料。<a href="tel:119">命の危険があるときは119</a></p>
  </main>`;
}

export function More({ app }) {
  const { data, update, nav, today } = app;
  const { settings } = data;
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(canInstall());
  useEffect(() => onInstallable(() => setReady(canInstall())), []);
  const set = (patch) => update((d) => updateSettings(d, patch));
  const field = (label, value, onInput, more = {}) => html`<label class="field"><span>${label}</span><input type="text" class="own" value=${value} onInput=${(e) => onInput(e.target.value)} autocomplete="off" ...${more} /></label>`;

  const writeOut = async () => {
    const name = `karada-no-akari-${compact(today)}.json`;
    const file = new File([exportText(data, new Date().toISOString())], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setNote('書き出しました。');
  };
  const readIn = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      app.replaceAll(parseImport(await file.text()));
      setNote('読み込みました。');
    } catch {
      setNote('このファイルは、読めませんでした。');
    }
  };

  return html`<main class="page more">
    <${Top} app=${app} />
    <h1 class="title" tabindex="-1">そのほか</h1>

    ${(ready || needsHomeScreen()) && html`<section>
      <h2>ホーム画面に入れる</h2>
      <p class="body">つぎから、ひと押しで開けます。通信がなくても使えます。</p>
      ${ready ? html`<button type="button" class="btn" onClick=${install}>ホーム画面に入れる</button>` : html`<button type="button" class="btn ghost" onClick=${() => nav.go('Start', { step: 'home' })}>入れかたを見る</button>`}
    </section>`}

    <section>
      <h2>先生に渡す紙に、のせる</h2>
      <div class="fields">
        ${field('名前', settings.name, (v) => set({ name: v }), { maxlength: 20 })}
        ${field('年齢', settings.age, (v) => set({ age: v.replace(/\D/g, '') }), { maxlength: 3, inputmode: 'numeric' })}
      </div>
      <p class="small">紙にだけ、のります。QRコードには入りません。</p>
    </section>

    <section>
      <h2>話せる人</h2>
      <div class="fields even">
        ${field('名前', settings.trusted.name, (v) => set({ trusted: { ...settings.trusted, name: v } }), { maxlength: 20 })}
        ${field('電話番号', settings.trusted.tel, (v) => set({ trusted: { ...settings.trusted, tel: v } }), { maxlength: 20, type: 'tel', inputmode: 'tel' })}
      </div>
      <p class="small">「人と話す」の、いちばん上に出ます。</p>
    </section>

    <section>
      <h2>記録</h2>
      <p class="body">記録は、このスマホの中だけにあります。だれにも送りません。スマホをかえるときは、書き出してください。</p>
      ${app.sample
        ? html`<p class="body">いまは、見本です。</p>`
        : html`<div class="btns">
            <button type="button" class="btn ghost" onClick=${writeOut}>書き出す</button>
            <label class="btn ghost file"><input type="file" accept="application/json,.json" onChange=${readIn} />読み込む</label>
          </div>
          ${sure
            ? html`<div class="open"><p class="body">ぜんぶの記録が消えます。もとには、もどせません。</p>
                <div class="btns"><button type="button" class="btn ghost" onClick=${() => setSure(false)}>やめる</button><button type="button" class="btn" onClick=${() => { app.replaceAll(emptyData()); nav.home(); }}>ぜんぶ消す</button></div></div>`
            : html`<button type="button" class="plain" onClick=${() => setSure(true)}>記録を、ぜんぶ消す</button>`}`}
      <p class="small" role="status">${note}</p>
    </section>

    <section>
      <h2>このアプリのこと</h2>
      <p class="body">つらいところと、ねむった時間を、先生に伝えるためのアプリです。診断や、治療はしません。つらさがつづくときは、病院で相談してください。</p>
      ${!app.sample && html`<button type="button" class="plain" onClick=${app.openSample}>見本を見る</button>`}
      <button type="button" class="plain" onClick=${() => nav.go('Thanks')}>使っている文字と部品</button>
      <p class="small">版 ${VERSION}。QRコードは、株式会社デンソーウェーブの登録商標です。</p>
    </section>
  </main>`;
}

/** The typefaces and libraries inside the app, with their licences word for word. */
export function Thanks({ app }) {
  const [words, setWords] = useState([]);
  useEffect(() => {
    const read = async (path) => (await fetch(new URL(path, document.baseURI))).text();
    Promise.all([read('./fonts/OFL.txt'), read('./js/vendor/LICENSES.txt')]).then(setWords, () => setWords(['ひらけませんでした。']));
  }, []);
  return html`<main class="page">
    <${Top} app=${app} />
    <h1 class="title" tabindex="-1">使っている<br />文字と部品</h1>
    <p class="body">しっぽり明朝B1、Zen角ゴシックNew、Preact、htm、qrcode-generator、jsQR。つくった人たちに、感謝します。</p>
    ${words.map((w) => html`<pre class="licence own" lang="en" tabindex="0">${w}</pre>`)}
  </main>`;
}
