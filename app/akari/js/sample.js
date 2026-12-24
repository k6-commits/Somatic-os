// A made-up person's fourteen days, so anyone can see what the record becomes. Never saved.

import { addDays } from './dates.js';
import { emptyData, normalize } from './store.js';

// [sleep in minutes, parts with feelings], oldest day first
const LOG = [
  [270, 'chest:kuru head:omoi waist:omoi'],
  [370, 'bladeL:omoi bladeR:omoi neck:omoi waist:omoi'],
  [420, ''],
  [380, 'belly:ita'],
  [290, 'chest:kuru belly:zawa waist:omoi'],
  [300, 'chest:kuru'],
  [360, 'head:omoi neck:omoi'],
  [260, 'chest:kuru throat:kuru waist:ita'],
  [280, 'chest:zawa waist:omoi'],
  [410, ''],
  [360, 'bladeL:omoi bladeR:omoi neck:omoi'],
  [290, 'chest:kuru head:ita'],
  [300, 'chest:omoi waist:omoi'],
  [270, 'chest:kuru'],
];

export function sampleData(today) {
  const data = emptyData();
  const first = addDays(today, 1 - LOG.length);
  LOG.forEach(([sleep, parts], i) => {
    const key = addDays(first, i);
    const time = (h, m) => new Date(`${key}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).toISOString();
    data.days[key] = {
      sleep,
      calm: parts ? null : time(9, 0),
      marks: parts.split(' ').filter(Boolean).map((x, k) => {
        const [part, feel] = x.split(':');
        return { part, feel, at: time(10 + k * 3, 20) };
      }),
      wish: null,
    };
  });
  data.settings.startedAt = new Date(`${first}T09:00:00`).toISOString();
  data.settings.name = 'さとみ';
  data.settings.age = '48';
  data.tell = { since: 'w2', group: 'chest', feel: 'kuru', so: 'sleep', asks: ['sleep'], tests: ['blood', 'ecg', 'xray'], result: 'clear' };
  return normalize(data);
}
