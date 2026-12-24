// The one page for the doctor, drawn as a picture (A4, 794 × 1123 units). A picture prints the same
// from every phone, and it can be sent to a printer or a convenience store when printing is not possible.

import { ASKS, FEEL, PART, RESULTS, isBackGroup, nameOf } from './parts.js';
import { parseKey, sleepClock } from './dates.js';
import { askNames, finding, partDays, second, sentence, strength, summary, testNames } from './record.js';
import { img } from './figure.js';

const W = 794;
const H = 1123;
const SCALE = 2.5; // about 240 dots per inch
const L = 56;
const R = W - 56;
const NAVY = '#12244F';
const RED = '#C2371C';
const RULE = '#B9C2D6';
const MINCHO = "'Shippori Mincho B1', 'Hiragino Mincho ProN', 'Noto Serif JP', serif";
const GOTHIC = "'Zen Kaku Gothic New', 'Hiragino Sans', 'Noto Sans JP', sans-serif";
const OWN = "'Hiragino Sans', 'Noto Sans JP', 'Yu Gothic UI', sans-serif";

// Where a line from a label meets the figure (250 × 308): the left edge of each spot in front, the right edge behind.
const SPOT = {
  front: { head: [101, 46], throat: [113, 90], shoulder: [62, 118], chest: [101, 137], belly: [103, 190], hands: [104, 229], leg: [36, 268] },
  back: { head: [147, 45], neck: [143, 91], shoulder: [188, 124], back: [150, 152], waist: [152, 205], hip: [155, 252] },
};

const pictures = new Map();
function picture(path) {
  if (!pictures.has(path)) {
    const im = new Image();
    im.src = img(path);
    pictures.set(path, im.decode().then(() => im, () => null));
  }
  return pictures.get(path);
}

/** The side of the body on which a group was lit on more days. */
function sideOf(record, id) {
  const days = (back) => record.days.filter((d) => d.parts.some((p) => PART[p].group === id && PART[p].back === back)).length;
  const front = days(false);
  const back = days(true);
  return back > front || (back === front && isBackGroup(id)) ? 'back' : 'front';
}

/** Move labels apart until none of them touch, keeping their order from top to bottom. */
function spread(list, top, bottom) {
  let y = top;
  for (const l of list) {
    l.y = Math.max(l.y, y + l.h / 2);
    y = l.y + l.h / 2;
  }
  let max = bottom;
  for (const l of [...list].reverse()) {
    l.y = Math.min(l.y, max - l.h / 2);
    max = l.y - l.h / 2;
  }
}

/** `blank` leaves a line for a name to be written by hand: a record read from a QR code has none. */
export async function drawSheet(record, { name = '', age = '', blank = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  if (document.fonts) await Promise.all(['800 20px "Shippori Mincho B1"', '500 20px "Zen Kaku Gothic New"', '700 20px "Zen Kaku Gothic New"'].map((f) => document.fonts.load(f, 'あ1').catch(() => {})));

  const font = (size, weight = 700, family = GOTHIC) => `${weight} ${size}px ${family}`;
  const text = (s, x, y, f, { color = NAVY, align = 'left', max = 0 } = {}) => {
    ctx.font = f;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if (max) ctx.fillText(s, x, y, max);
    else ctx.fillText(s, x, y);
    return ctx.measureText(s).width;
  };
  const line = (x1, y1, x2, y2, color = NAVY, w = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  /** The largest size, from `size` down to `min`, at which the words fit into `width`. */
  const fit = (s, width, size, min, weight, family) => {
    let n = size;
    for (; n > min; n -= 0.5) {
      ctx.font = font(n, weight, family);
      if (ctx.measureText(s).width <= width) break;
    }
    return font(n, weight, family);
  };

  const s = summary(record);
  const main = record.tell && s.groups.some((g) => g.id === record.tell.group) ? record.tell.group : s.groups.length ? s.groups[0].id : null;

  // who, and which days
  text('診察の前に、読んでください', L, 57, font(17));
  const days = `${s.span}、${s.n}日間の記録`;
  const wDays = text(days, R, 57, font(14, 500), { align: 'right' });
  if (name) text(`${name}${age ? `（${age}歳）` : ''}`, R - wDays - 16, 57, font(14, 700, OWN), { align: 'right', max: 250 });
  else if (age) text(`${age}歳`, R - wDays - 16, 57, font(14, 700), { align: 'right' });
  else if (blank) {
    text('名前', R - wDays - 226, 57, font(14, 500));
    line(R - wDays - 192, 60, R - wDays - 20, 60, '#8F9BB8');
  }
  line(L, 70, R, 70, NAVY, 1.5);

  // the sentence
  const say = sentence(record.tell) || 'この14日の記録です。';
  text(say, L, 116, fit(say, R - L, 31, 22, 800, MINCHO));
  const more = second(record);
  if (more) text(more, L, 154, fit(more, R - L, 17, 12, 700, GOTHIC));

  // the two figures, redder where it was lit on more days
  const FIG = { front: [158, 180], back: [386, 180] };
  const counts = partDays(record);
  for (const side of ['front', 'back']) {
    const [fx, fy] = FIG[side];
    const base = await picture(`paper/side-${side}`);
    if (base) ctx.drawImage(base, fx, fy, 250, 308);
    for (const [id, n] of Object.entries(counts)) {
      if (PART[id].back !== (side === 'back')) continue;
      const ink = await picture(`paper/${id}`);
      if (!ink) continue;
      ctx.globalAlpha = strength(n, s.n);
      ctx.drawImage(ink, fx, fy, 250, 308);
      ctx.globalAlpha = 1;
    }
    text(side === 'front' ? 'まえ' : 'うしろ', fx + 125, 507, font(15), { align: 'center' });
    text(side === 'front' ? '右' : '左', fx + 34, 507, font(13), { align: 'center' });
    text(side === 'front' ? '左' : '右', fx + 216, 507, font(13), { align: 'center' });
  }
  const big = new Set(s.groups.slice(0, 2).filter((g) => g.n >= 4).map((g) => g.id));
  for (const side of ['front', 'back']) {
    const [fx, fy] = FIG[side];
    const list = s.groups
      .filter((g) => sideOf(record, g.id) === side)
      .map((g) => ({ ...g, big: big.has(g.id), h: big.has(g.id) ? 42 : 31, at: SPOT[side][g.id], y: fy + SPOT[side][g.id][1] }))
      .sort((a, b) => a.at[1] - b.at[1]);
    spread(list, 186, 490);
    for (const g of list) {
      const [a, b, c] = g.big ? [20, 38, 16] : [15, 24, 13];
      ctx.font = font(a);
      const w1 = ctx.measureText(g.name).width;
      ctx.font = font(b, 800, MINCHO);
      const w2 = ctx.measureText(String(g.n)).width;
      const width = w1 + 5 + w2 + 4 + c;
      const x = side === 'front' ? L : R - width;
      const base = g.y + b * 0.36;
      text(g.name, x, base, font(a));
      text(String(g.n), x + w1 + 5, base, font(b, 800, MINCHO));
      text('日', x + w1 + 5 + w2 + 4, base, font(c));
      const px = fx + g.at[0];
      const py = fy + g.at[1];
      const from = side === 'front' ? x + width + 8 : x - 8;
      line(from, g.y, px, py, '#FFFFFF', 4);
      line(from, g.y, px, py, NAVY, 1.2);
      ctx.fillStyle = NAVY;
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // the days
  const f = main ? finding(record, main) : null;
  const found = f ? f.line : 'どこも、つらくない日がつづいています。';
  text(found, L, 554, fit(found, R - L, 19, 13, 800, MINCHO));
  const top = 568;
  const x0 = L + 58;
  const cw = 41;
  const hot = main ? new Set(s.groups.find((g) => g.id === main).on.map((on, i) => (on ? i : -1))) : new Set();
  const rowH = Math.min(24, 214 / Math.max(1, s.groups.length));
  const rows0 = top + 122;
  const end = rows0 + rowH * s.groups.length;
  ctx.fillStyle = '#FDF0EA';
  s.cols.forEach((_, i) => {
    if (hot.has(i)) ctx.fillRect(x0 + cw * i, top + 41, cw, end - top - 41);
  });
  s.cols.forEach((c, i) => {
    const x = x0 + cw * i + cw / 2;
    const first = i > 0 && c.day === 1;
    text(first ? `${parseKey(c.key).getMonth() + 1}/1` : String(c.day), x, top + 15, font(first ? 13 : 15), { align: 'center' });
    text(c.weekday, x, top + 33, font(12, 500), { align: 'center' });
    if (c.sleep !== null) {
      const h = Math.max(1.5, Math.min(62, c.sleep * 0.1333));
      ctx.fillStyle = hot.has(i) ? NAVY : '#AEB9D3';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - 9, top + 101 - h, 18, h, [Math.min(4, h), Math.min(4, h), 0, 0]);
      else ctx.rect(x - 9, top + 101 - h, 18, h);
      ctx.fill();
      text(sleepClock(c.sleep), x, top + 116, font(13, hot.has(i) ? 700 : 500), { align: 'center' });
    } else text('–', x, top + 116, font(13, 500), { align: 'center' });
  });
  line(L, top + 41, R, top + 41, RULE);
  line(L, rows0, R, rows0, RULE);
  text('睡眠', L, top + 116, font(14));
  if (s.sleep.avg !== null) {
    text('平均', R, top + 98, font(12), { align: 'right' });
    text(sleepClock(s.sleep.avg), R, top + 116, font(14), { align: 'right' });
  }
  s.groups.forEach((g, r) => {
    const y = rows0 + rowH * r;
    text(g.name, L, y + rowH / 2 + 5, font(14));
    text(`${g.n}日`, R, y + rowH / 2 + 5, font(14), { align: 'right' });
    g.on.forEach((on, i) => {
      if (!on) return;
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(x0 + cw * i + cw / 2, y + rowH / 2, 6.5, 0, Math.PI * 2);
      ctx.fill();
    });
    line(L, y + rowH, R, y + rowH, RULE);
  });
  const gaps = s.seen < s.n || s.sleep.n < s.n ? '「–」は、記録のない日。' : '';
  text(`赤い丸が、つらかった日。睡眠は、前の晩にねむれた時間（時間:分）です。${gaps}`, L, end + 19, font(13, 500));
  const felt = s.groups.filter((g) => g.feel && g.feel !== 'nazo').slice(0, 5).map((g) => `${g.name}「${FEEL[g.feel].name}」`);
  const extra = [felt.length ? `感じ方：${felt.join('、')}。` : '', s.nights ? `夜10時から朝5時までにつらかった日は、${s.nights}日。` : ''].join('');
  if (extra) text(extra, L, end + 39, fit(extra, R - L, 13, 10, 500, GOTHIC));

  // tests, wishes, and room for the doctor's word
  const low = 950;
  const h2 = (t, x, size = 19) => text(t, x, low + size * 0.9, font(size, 800, MINCHO));
  h2('これまでの検査', L);
  const names = testNames(record);
  const lines = [];
  for (const n of names) {
    const last = lines.length - 1;
    ctx.font = font(14, 500);
    if (last >= 0 && ctx.measureText(`${lines[last]}・${n}`).width <= 196) lines[last] += `・${n}`;
    else lines.push(n);
  }
  let y = low + 44;
  for (const t of lines) {
    text(t, L, y, font(14, 500));
    y += 24;
  }
  text(record.result ? nameOf(RESULTS, record.result) : names.length ? '' : '（書いていません）', L, y, font(14, record.result ? 700 : 500));

  const x2 = L + 218;
  h2('きょう、聞きたいこと', x2);
  ASKS.forEach((a, i) => {
    const on = record.asks.includes(a.id);
    const yy = low + 32 + i * 25;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x2 + 1, yy, 15, 15, 3);
    else ctx.rect(x2 + 1, yy, 15, 15);
    ctx.fillStyle = on ? NAVY : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (on) {
      line(x2 + 4.6, yy + 7.8, x2 + 7.4, yy + 10.6, '#FFFFFF', 2);
      line(x2 + 7.4, yy + 10.6, x2 + 12.6, yy + 5, '#FFFFFF', 2);
    }
    text(a.name, x2 + 26, yy + 12.5, font(14, on ? 700 : 500));
  });

  const x3 = 520;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x3, low - 2, R - x3, 122, 12);
  else ctx.rect(x3, low - 2, R - x3, 122);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text('先生から、ひとこと', x3 + 14, low + 22, font(16, 800, MINCHO));
  for (const dy of [52, 79, 106]) line(x3 + 14, low + dy, R - 14, low + dy, '#8F9BB8');

  text('本人の記録をまとめたもので、診断ではありません。', L, 1097, font(12, 500));
  text(record.sample ? 'からだのあかり（見本。人物と記録は架空です）' : 'からだのあかり', R, 1097, font(12, 500), { align: 'right' });
  return canvas;
}

/** The same page in words, for people who listen to the screen. */
export function sheetWords(record) {
  const s = summary(record);
  return [sentence(record.tell), second(record), `${s.span}の記録。`, ...s.groups.map((g) => `${g.name}、${g.n}日。`), s.sleep.avg !== null ? `ねむりは、平均${sleepClock(s.sleep.avg)}。` : '', ...askNames(record).map((a) => `${a}。`)].join('');
}
