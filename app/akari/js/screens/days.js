// Fourteen days as fourteen small lanterns, and one of those days up close.

import { html, useState } from '../vendor/preact-htm.js';
import { FEEL, FEELS, GROUP, PART, isBackGroup } from '../parts.js';
import { addDays, dayNumber, hm, mdw, sleepWords } from '../dates.js';
import { DAYS, finding, recordOf, summary } from '../record.js';
import { removeMark, setCalm, setFeel } from '../store.js';
import { Still } from '../figure.js';
import { Chips, Icon, Top } from '../ui.js';

/** The same place, seen from the other side. */
const OTHER = { shoulderL: 'bladeL', shoulderR: 'bladeR', head: 'nape', bladeL: 'shoulderL', bladeR: 'shoulderR', nape: 'head' };

/** The lamps of one small lantern: the chosen part bright, the others only a trace. */
function lit(parts, group, back) {
  const out = {};
  for (const id of parts) {
    const at = PART[id].back === back ? id : OTHER[id];
    if (at) out[at] = Math.max(out[at] || 0, PART[id].group === group ? 1 : 0.16);
  }
  return out;
}

export function Fourteen({ app, params }) {
  const { data, nav, today } = app;
  const record = recordOf(data, today);
  const s = summary(record);
  // The chosen part is kept with the screen, so it is still chosen after a look at one of the days.
  const group = s.groups.some((g) => g.id === params.group) ? params.group : s.groups.length ? s.groups[0].id : null;
  const end = s.n ? s.to : today;
  const f = group ? finding(record, group) : null;
  const back = group ? isBackGroup(group) : false;
  const none = s.n ? { title: 'どこも、\nともっていません。', sub: '平気だった日も、\n先生には\n手がかりです。' } : { title: 'まだ、灯は\nともっていません。', sub: 'さわった日から、\nここに並びます。' };

  return html`<main class="page fourteen">
    <${Top} app=${app} />
    <h1 class="title" tabindex="-1" aria-live="polite">${f ? f.title : none.title}</h1>
    <ol class="lanterns">
      <li class="sub"><p>${f ? f.sub : none.sub}</p></li>
      ${Array.from({ length: DAYS }, (_, i) => {
        const key = addDays(end, i - DAYS + 1);
        const day = data.days[key];
        const parts = day ? day.marks.map((m) => m.part) : [];
        const on = group && parts.some((p) => PART[p].group === group);
        const seen = Boolean(day && (parts.length || day.sleep !== null || day.calm));
        const names = [...new Set(parts.map((p) => GROUP[PART[p].group].name))].join('、');
        return html`<li key=${key}><button type="button" class=${`day ${on ? 'on' : ''} ${seen ? '' : 'none'}`} onClick=${() => nav.go('Day', { key })}
          aria-label=${`${mdw(key)}：${names || (seen ? 'どこも、ともらなかった' : '記録なし')}`}>
          <${Still} small back=${back} parts=${lit(parts, group, back)} />
          <span aria-hidden="true">${key === today ? 'きょう' : `${dayNumber(key)}日`}</span>
        </button></li>`;
      })}
    </ol>
    <div class="bar">
      ${s.groups.length > 1 && html`<${Chips} label="見たいところ" list=${s.groups} value=${group} onPick=${(id) => nav.swap('Fourteen', { group: id })} />`}
      <button type="button" class="btn" onClick=${() => nav.go('Tell')}>先生に、伝える</button>
      ${data.visits.length > 0 && html`<button type="button" class="plain center" onClick=${() => nav.go('After')}>診察の前と後</button>`}
    </div>
  </main>`;
}

export function Day({ app, params }) {
  const { data, update, nav, today } = app;
  const { key } = params;
  const day = data.days[key] || { marks: [], sleep: null, calm: null };
  const [open, setOpen] = useState(null);
  const now = key === today;
  const parts = {};
  for (const m of day.marks) parts[m.part] = 1;
  const marks = [...day.marks].sort((a, b) => ((a.at || '') < (b.at || '') ? -1 : 1));
  const id = (m) => `${m.part} ${m.at}`;

  return html`<main class="page">
    <${Top} app=${app} />
    <h1 class="title" tabindex="-1">${mdw(key)}${now ? '、きょう' : ''}</h1>
    <div class="pair" aria-hidden="true">
      <${Still} parts=${parts} dim=${0.2} />
      <${Still} back parts=${parts} dim=${0.2} />
    </div>
    <ul class="rows">
      <li><button type="button" class="row" onClick=${() => nav.go('Sleep', { key })}>
        <span>前の晩のねむり</span><b>${day.sleep === null ? '記録なし' : day.sleep === 0 ? 'ねむれなかった' : sleepWords(day.sleep)}</b><${Icon} name="next" size=${20} />
      </button></li>
      ${marks.map((m) => html`<li key=${id(m)}>
        <button type="button" class="row" aria-expanded=${open === id(m) ? 'true' : 'false'} onClick=${() => setOpen(open === id(m) ? null : id(m))}>
          <span>${PART[m.part].name}</span><b>${m.feel ? FEEL[m.feel].name : '言葉は、まだ'}</b><small>${m.at ? hm(m.at) : ''}</small>
        </button>
        ${open === id(m) && html`<div class="open">
          <${Chips} wrap label="どんな感じ" list=${FEELS} value=${m.feel} onPick=${(f) => { update((d) => setFeel(d, key, m.part, m.at, f)); setOpen(null); }} />
          <button type="button" class="plain" onClick=${() => { update((d) => removeMark(d, key, m.part, m.at)); setOpen(null); }}>この灯を、消す</button>
        </div>`}
      </li>`)}
      ${!marks.length && html`<li><button type="button" class="row" aria-pressed=${day.calm ? 'true' : 'false'} onClick=${() => update((d) => setCalm(d, key, day.calm ? null : new Date().toISOString()))}>
        <span>どこも平気</span><b>${day.calm ? 'のこしました' : '記録なし'}</b>${day.calm ? html`<${Icon} name="check" size=${20} />` : ''}
      </button></li>`}
    </ul>
    <div class="bar"><button type="button" class="btn" onClick=${() => (now ? nav.home() : nav.go('Touch', { day: key }))}>${now ? 'もうひとつ、灯す' : 'この日に、灯す'}</button></div>
  </main>`;
}
