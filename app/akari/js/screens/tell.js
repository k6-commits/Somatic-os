// "I can't say it well." One sentence, put together by touching its words, and read aloud if wanted.

import { html, useEffect, useRef, useState } from '../vendor/preact-htm.js';
import { ASKS, FEELS, GROUP, GROUPS, FEEL, PARTS, RESULTS, SINCE, SO, TESTS, isBackGroup, nameOf } from '../parts.js';
import { recordOf, sentence, summary, untilVisit } from '../record.js';
import { flipAsk, flipTest, setTell } from '../store.js';
import { Still } from '../figure.js';
import { Chips, Icon, Top } from '../ui.js';

/** Every lamp of a group, on the side of the body where it is best seen. */
export function lampsOf(group) {
  const back = isBackGroup(group);
  return { back, parts: Object.fromEntries(PARTS.filter((p) => p.group === group && p.back === back).map((p) => [p.id, 1])) };
}

/** Read Japanese aloud. Returns false when this phone has no voice for it. */
export function speak(text, onEnd) {
  const talk = window.speechSynthesis;
  if (!talk || !window.SpeechSynthesisUtterance) return false;
  const voices = talk.getVoices();
  if (voices.length && !voices.some((v) => /^ja/i.test(v.lang))) return false;
  talk.cancel();
  const u = new window.SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP';
  u.rate = 0.9;
  u.onend = onEnd;
  u.onerror = onEnd;
  talk.speak(u);
  return true;
}

export function Tell({ app }) {
  const { data, update, nav, today } = app;
  const record = recordOf(data, today);
  const known = summary(record).groups;
  // Without any record the person still chooses the place; nothing is put into their mouth.
  const tell = record.tell || { since: data.tell.since || 'd3', group: null, feel: data.tell.feel || 'nazo', so: data.tell.so || 'hard' };
  const [at, setAt] = useState('group');
  const [talking, setTalking] = useState(false);
  const [mute, setMute] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    };
  }, []);

  const lists = {
    since: [...SINCE.slice(-1), ...SINCE.slice(0, -1)], // today first; the list itself is in the order of the QR format
    // The parts from the record come first.
    group: [...known, ...GROUPS.filter((g) => !known.some((k) => k.id === g.id))].map((g) => ({ id: g.id, name: g.name })),
    feel: FEELS.map((f) => ({ id: f.id, name: f.te })),
    so: SO,
  };
  const word = (k, text) => html`<button type="button" class="word" aria-pressed=${at === k ? 'true' : 'false'} onClick=${() => setAt(k)}>${text}</button>`;
  // Another place brings its own word from the record.
  const choose = (id) => update((d) => setTell(d, at === 'group' && record.feels[id] ? { group: id, feel: null } : { [at]: id }));
  const figure = lampsOf(tell.group || 'chest');
  const say = () => {
    setTalking(true);
    const text = [sentence(tell), ...data.tell.asks.map((id) => `${nameOf(ASKS, id)}です。`)].join('');
    if (!speak(text, () => alive.current && setTalking(false))) {
      setTalking(false);
      setMute(true);
    }
  };

  return html`<main class="page has-hero tell">
    <div class="hero" aria-hidden="true"><${Still} back=${figure.back} parts=${tell.group ? figure.parts : {}} dim=${0.34} /></div>
    <${Top} app=${app} title=${{ 0: 'きょう、病院。', 1: 'あした、病院。' }[untilVisit(data, today)] || '先生へ'} />
    <h1 class="sr-only" tabindex="-1">先生に伝える言葉</h1>
    <div class="sentence" aria-live="polite">
      <p>${word('since', nameOf(SINCE, tell.since))}から、</p>
      <p>${word('group', tell.group ? GROUP[tell.group].name : 'どこ')}が${word('feel', FEEL[tell.feel].te)}、</p>
      <p>${word('so', nameOf(SO, tell.so))}。</p>
    </div>
    <${Chips} wrap label="言葉をえらぶ" list=${lists[at]} value=${tell[at]} onPick=${choose} />
    <section>
      <h2>きょう、聞きたいこと</h2>
      <${Chips} wrap label="聞きたいこと" list=${ASKS} value=${data.tell.asks} onPick=${(id) => update((d) => flipAsk(d, id))} />
    </section>
    <section>
      <h2>これまでに、受けた検査</h2>
      <${Chips} wrap label="受けた検査" list=${TESTS} value=${data.tell.tests} onPick=${(id) => update((d) => flipTest(d, id))} />
      ${(data.tell.tests.length > 0 || data.tell.result) && html`<${Chips} wrap label="検査の結果" list=${RESULTS} value=${data.tell.result} onPick=${(id) => update((d) => setTell(d, { result: d.tell.result === id ? null : id }))} />`}
    </section>
    <div class="bar">
      ${mute && html`<p class="hint" role="status">このスマホでは、声が出せません。画面を、見せてください。</p>`}
      <div class="btns">
        <button type="button" class="btn ghost" disabled=${!tell.group || talking} onClick=${say}><${Icon} name="voice" size=${24} />${talking ? '話しています' : 'かわりに言う'}</button>
        <button type="button" class="btn" disabled=${!tell.group} onClick=${() => nav.go('Show')}>先生に見せる</button>
      </div>
    </div>
  </main>`;
}
