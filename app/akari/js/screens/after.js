// After the visit: the doctor's word, the next appointment, and the fourteen days before and after.

import { html, useState } from '../vendor/preact-htm.js';
import { GROUP } from '../parts.js';
import { hm, keyOf, md, mdw, sleepWords } from '../dates.js';
import { DAYS, compare, strength } from '../record.js';
import { FROM_DOCTOR } from '../code.js';
import { addVisit, removeVisit, setNext, setSaid } from '../store.js';
import { Still } from '../figure.js';
import { Camera, PhotoButton } from '../qr.js';
import { Icon, Top } from '../ui.js';
import { lampsOf } from './tell.js';

export function After({ app }) {
  const { data, update, nav, now, today } = app;
  const visit = data.visits[data.visits.length - 1] || null;
  const [writing, setWriting] = useState(false);
  const next = data.next && new Date(data.next) > now ? data.next : null;

  if (!visit) {
    return html`<main class="page">
      <${Top} app=${app} />
      <h1 class="title" tabindex="-1">診察の日を、<br />のこします。</h1>
      <p class="body">その日の前と後で、あかりがどう変わったかを、くらべられます。</p>
      <div class="bar"><button type="button" class="btn" onClick=${() => update((d) => addVisit(d, today))}>きょう、診てもらった</button></div>
    </main>`;
  }

  const c = compare(data, visit.key, today);
  const enough = c.ready && c.before.seen >= DAYS / 2 && c.after.seen >= DAYS / 2;
  const name = c.group ? GROUP[c.group].name : '';
  const figure = lampsOf(c.group || 'chest');
  const lit = (n) => Object.fromEntries(Object.keys(figure.parts).map((p) => [p, n ? 0.08 + 0.92 * strength(n, DAYS) : 0]));
  // Compared as a share of the days that were recorded, so that missing days do not look like better ones.
  const change = enough ? c.after.n / c.after.seen - c.before.n / c.before.seen : 0;
  const title = !c.group
    ? 'おつかれさまでした。'
    : !c.ready
      ? visit.key === today ? 'おつかれさまでした。' : `あと${c.left}日で、\nくらべられます。`
      : !enough
        ? '記録が少なくて、\nくらべられません。'
        : change <= -0.14 ? `${name}のあかりが、\nへりました。` : change >= 0.14 ? `${name}のあかりが、\nふえました。` : `${name}のあかりは、\nかわりません。`;
  const word = !enough
    ? `${md(c.until)}になると、診察の前の14日と、あとの14日を、くらべられます。`
    : change >= 0.14 ? 'ふえたことも、先生に伝えてください。' : change <= -0.14 ? 'なにが効いたのかは、先生と話すこと。' : 'かわらないことも、先生には手がかりです。';

  return html`<main class="page after">
    <${Top} app=${app} />
    <h1 class="title" tabindex="-1">${title}</h1>
    ${c.group && html`<div class="versus">
      <div><${Still} back=${figure.back} parts=${lit(c.before.n)} dim=${0.2} label=${`診察の前の14日。${name}が${c.before.n}日`} /></div>
      <${Icon} name="next" size=${30} />
      <div class=${c.ready ? '' : 'later'}><${Still} back=${figure.back} parts=${lit(c.after.n)} dim=${0.2} label=${c.ready ? `あとの14日。${name}が${c.after.n}日` : 'あとの14日。まだ途中'} /></div>
      <dl><dt>診察の前の14日</dt><dd><b class="num">${c.before.n}<small>日</small></b></dd><dd>${c.before.sleep !== null ? `ねむり ${sleepWords(c.before.sleep)}` : ''}</dd></dl>
      <dl><dt>そのあとの14日</dt><dd><b class="num">${c.ready ? html`${c.after.n}<small>日</small>` : html`<small>あと</small>${c.left}<small>日</small>`}</b></dd><dd>${c.ready && c.after.sleep !== null ? `ねむり ${sleepWords(c.after.sleep)}` : ''}</dd></dl>
    </div>`}
    <p class="body center">${c.group || c.ready ? word : ''}</p>

    <section>
      <h2>先生のひとこと</h2>
      ${writing
        ? html`<label class="field"><span class="sr-only">先生のひとこと</span><textarea class="own" rows="3" maxlength="200" value=${visit.said} onInput=${(e) => { const said = e.target.value; update((d) => setSaid(d, visit.key, said)); }}></textarea></label>
          <button type="button" class="btn ghost" onClick=${() => setWriting(false)}>これでいい</button>`
        : html`${visit.said && html`<p class="said own">${visit.said}</p>`}
          <div class="btns">
            <button type="button" class="btn ghost" onClick=${() => setWriting(true)}>${visit.said ? '書きなおす' : '書いておく'}</button>
            <button type="button" class="btn ghost" onClick=${() => nav.go('Word', { key: visit.key })}><${Icon} name="camera" />QRを読む</button>
          </div>`}
    </section>

    <section>
      <h2>つぎの予約</h2>
      ${next && html`<p class="body">${mdw(keyOf(new Date(next)))} ${hm(next)}</p>`}
      <label class="field"><span class="sr-only">つぎの予約の日と時間</span><input type="datetime-local" class="own" value=${data.next || ''} onInput=${(e) => { const v = e.target.value; update((d) => setNext(d, v || null)); }} /></label>
    </section>

    <section>
      <h2>診察の日</h2>
      <p class="body">${mdw(visit.key)}</p>
      <div class="btns">
        ${visit.key !== today && html`<button type="button" class="btn ghost" onClick=${() => update((d) => addVisit(d, today))}>きょうも、診てもらった</button>`}
        <button type="button" class="btn ghost" onClick=${() => { update((d) => removeVisit(d, visit.key)); if (data.visits.length === 1) nav.back(); }}>この日を、取り消す</button>
      </div>
    </section>
    <div class="bar"><button type="button" class="btn" onClick=${() => (enough ? nav.go('Tell') : nav.home())}>${enough ? 'つぎに伝えることを、用意する' : 'これでいい'}</button></div>
  </main>`;
}

/** Reads the code on the doctor's screen. The camera is only on while this screen is open. */
export function Word({ app, params }) {
  const { update, nav } = app;
  const [said, setWord] = useState(null);
  const [note, setNote] = useState('');
  const take = (text) => {
    if (!text.startsWith(FROM_DOCTOR)) {
      setNote('これは、先生のひとことではないようです。');
      return false;
    }
    setNote('');
    setWord(text.slice(FROM_DOCTOR.length).trim().slice(0, 200));
    return true;
  };
  return html`<main class="page read">
    <${Top} app=${app} />
    ${said === null
      ? html`<h1 class="title" tabindex="-1">先生の画面を、<br />うつしてください。</h1>
          <${Camera} onText=${take} />
          <p class="body center" role="status">${note}</p>
          <div class="bar"><${PhotoButton} onText=${take} onMiss=${() => setNote('QRコードが、見つかりませんでした。')}>写真から、読む<//></div>`
      : html`<h1 class="title" tabindex="-1">先生の、ひとこと。</h1>
          <p class="said own">${said}</p>
          <div class="bar"><div class="btns">
            <button type="button" class="btn ghost" onClick=${() => setWord(null)}>もう一度</button>
            <button type="button" class="btn wide" onClick=${() => { update((d) => setSaid(d, params.key, said)); if (params.then) nav.swap(params.then); else nav.back(); }}>のこす</button>
          </div></div>`}
  </main>`;
}
