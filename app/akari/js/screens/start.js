// The first screen, and how to put the app on an iPhone's home screen before the first record.

import { html, useState } from '../vendor/preact-htm.js';
import { updateSettings } from '../store.js';
import { isInsideApp, needsHomeScreen } from '../home.js';
import { Lantern } from '../figure.js';
import { BackButton, Icon } from '../ui.js';

export function Start({ app, params }) {
  const { update, nav, openSample, data } = app;
  const [home, setHome] = useState(params.step === 'home');
  const begun = Boolean(data.settings.startedAt);
  const begin = () => {
    update((d) => updateSettings(d, { startedAt: new Date().toISOString() }));
    nav.home();
  };

  if (home) {
    return html`<main class="page">
      <div class="top"><${BackButton} onClick=${() => (begun ? nav.back() : setHome(false))} /></div>
      <h1 class="title" tabindex="-1">さきに、<br />ホーム画面へ。</h1>
      <p class="body">iPhoneのSafariは、7日ひらかないと、記録を消すことがあります。ホーム画面に入れると、消えません。</p>
      <ol class="howto">
        <li><span>1</span><p>画面の下か上にある、<b class="share"><${Icon} name="share" size=${24} />共有</b> をおす</p></li>
        <li><span>2</span><p>「ホーム画面に追加」を、えらぶ</p></li>
        <li><span>3</span><p>ホーム画面の「からだのあかり」から、ひらく</p></li>
      </ol>
      ${isInsideApp() && html`<p class="body">いまは、ほかのアプリの中で開いています。さきに、Safariで開きなおしてください。</p>`}
      <div class="bar"><button type="button" class="btn ghost" onClick=${() => (begun ? nav.back() : begin())}>${begun ? 'もどる' : '入れずに、はじめる'}</button></div>
    </main>`;
  }

  return html`<main class="stage start">
    <${Lantern} still label="" side=${{ back: false, turning: false }} onSide=${() => {}} shade=${0.3} lamps=${[{ part: 'chest', level: 0.9, beat: 'omoi' }]} />
    <div class="ask-row"><h1 class="title" tabindex="-1">つらいところに、<br />さわるだけ。</h1><p class="body">14日で、先生に見せる1枚になります。</p></div>
    <div class="low">
      <div class="btns">
        <button type="button" class="btn ghost" onClick=${openSample}>見本を見る</button>
        <button type="button" class="btn wide" onClick=${() => (needsHomeScreen() ? setHome(true) : begin())}>はじめる</button>
      </div>
      <p class="small center">記録は、このスマホの中だけ。<br />病気を、きめるものではありません。</p>
    </div>
  </main>`;
}
