import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expected } from '../../scripts/akari-offline.mjs';

const root = fileURLToPath(new URL('../../app/akari/', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [relative(root, join(dir, name))]));
const files = walk(root);
const own = files.filter((f) => /\.(js|html|webmanifest)$/.test(f) && !f.includes('vendor/') && f !== 'sw.js');

test('the offline list and its fingerprint are up to date', () => {
  assert.equal(read('sw.js'), expected(), 'run: node scripts/akari-offline.mjs');
  assert.ok(read('sw.js').includes("'./index.html'") && read('sw.js').includes("'./sensei/index.html'"));
});

test('every file that the code asks for exists', () => {
  const missing = [];
  for (const f of files.filter((x) => x.endsWith('.js') && x !== 'sw.js' && !x.includes('vendor/'))) {
    for (const [, path] of read(f).matchAll(/(?:from |import\()'(\.[^']+)'/g)) {
      const target = relative(root, resolve(root, dirname(f), path));
      if (!files.includes(target)) missing.push(`${f}: ${path}`);
    }
  }
  for (const f of files.filter((x) => x.endsWith('.css'))) {
    for (const [, path] of read(f).matchAll(/url\('([^']+)'\)/g)) if (!files.includes(relative(root, resolve(root, dirname(f), path)))) missing.push(`${f}: ${path}`);
  }
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    for (const [, path] of read(f).matchAll(/(?:href|src)="(\.[^"]+)"/g)) if (!files.includes(relative(root, resolve(root, dirname(f), path)))) missing.push(`${f}: ${path}`);
  }
  assert.deepEqual(missing, []);
});

test('the typefaces hold every letter that the app shows', () => {
  const letters = new Set(readFileSync(fileURLToPath(new URL('../../scripts/akari-letters.txt', import.meta.url)), 'utf8'));
  const missing = new Set();
  for (const f of own) {
    // Comments are for people who read the code, not for the screen.
    const text = read(f).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/(^|\s)\/\/.*$/gm, '');
    for (const c of text) if (c.codePointAt(0) > 0x7e && !letters.has(c)) missing.add(c);
  }
  assert.deepEqual([...missing], [], 'run: python scripts/akari-fonts.py (see the notes in that file)');
});

test('nothing is loaded from, or sent to, another address', () => {
  for (const f of own) {
    const text = read(f).replace(/xmlns="[^"]*"/g, '');
    assert.doesNotMatch(text, /https?:\/\/(?!\$)/, `${f} names an outside address`);
    assert.doesNotMatch(text, /sendBeacon|XMLHttpRequest|WebSocket|EventSource/, f);
  }
  for (const page of ['index.html', 'sensei/index.html']) {
    const policy = read(page).match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.match(policy, /default-src 'none'/);
    assert.match(policy, /connect-src 'self'/);
    assert.doesNotMatch(policy, /unsafe|https?:|\*/);
  }
});

test('the app never names an illness and never gives a score', () => {
  for (const f of own) {
    const text = read(f).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/(^|\s)\/\/.*$/gm, '');
    assert.doesNotMatch(text, /うつ病|鬱|適応障害|不安障害|双極|自律神経失調|不眠症|点数|スコア|重症|軽症/, f);
  }
});
