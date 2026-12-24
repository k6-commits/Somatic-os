// Writes the list of files that からだのあかり keeps for offline use into app/akari/sw.js,
// each with a fingerprint of its contents.
// usage: node scripts/akari-offline.mjs
// A unit test (tests/unit/akari-offline.test.mjs) fails if the list and the files drift apart.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../app/akari/', import.meta.url));
const SW = join(ROOT, 'sw.js');
// Read only when someone opens them, so they are not worth a place on the phone.
const SKIP = new Set(['sw.js', 'js/vendor/LICENSES.txt', 'fonts/OFL.txt']);

const walk = (dir) =>
  readdirSync(dir)
    .sort()
    .flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [relative(ROOT, join(dir, name))]));

const fingerprint = (x) => createHash('sha256').update(x).digest('hex').slice(0, 10);

function block(files, prefix) {
  const lines = files.map((f) => `  './${f}': '${fingerprint(readFileSync(join(ROOT, f)))}',\n`).join('');
  return { name: `karada-no-akari-${prefix}-${fingerprint(lines)}`, list: `{\n${lines}}` };
}

/** The text of sw.js as it should be for the files that are there now. */
export function expected() {
  const all = walk(ROOT).filter((f) => !SKIP.has(f));
  const app = block(all.filter((f) => !f.startsWith('img/')), 'app');
  const pictures = block(all.filter((f) => f.startsWith('img/')), 'img');
  const part = `// <files>
const APP = '${app.name}';
const APP_FILES = ${app.list};
const PICTURES = '${pictures.name}';
const PICTURE_FILES = ${pictures.list};
// </files>`;
  return readFileSync(SW, 'utf8').replace(/\/\/ <files>[\s\S]*\/\/ <\/files>/, () => part);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(SW, expected());
  console.log('wrote app/akari/sw.js');
}
