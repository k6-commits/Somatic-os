// Offline support, made for a waiting room with a weak signal: everything is answered from the
// phone first, and the network is only asked for what is missing. The records never pass through
// here (they live in localStorage).
//
// Every file below is listed with a fingerprint. A changed file therefore always arrives with the next
// launch, the pictures are only fetched again when one of them has changed, and a half-finished update
// (new and old files side by side on the server) is thrown away and tried again later.
// Written by scripts/akari-offline.mjs. Run it after changing any file of this app.

// <files>
const APP = 'karada-no-akari-app-1257685a17';
const APP_FILES = {
  './css/akari.css': 'abfcc16e97',
  './css/sensei.css': 'b7f8372b01',
  './fonts/gothic-500.woff2': '22d2f8dd0b',
  './fonts/gothic-700.woff2': 'e1e3826419',
  './fonts/mincho-700.woff2': '1cdd686429',
  './fonts/mincho-800.woff2': 'c8f18df5cc',
  './icons/apple-touch-icon.png': 'a8cdffe56c',
  './icons/icon-192.png': '5c856ad002',
  './icons/icon-512.png': 'e5db4e0f86',
  './icons/icon-maskable-512.png': '2fe0fcc179',
  './index.html': '7e0a079c42',
  './js/awake.js': '76b54c2175',
  './js/code.js': '12b3e68877',
  './js/dates.js': '2f2661ac19',
  './js/figure.js': '9305236be5',
  './js/home.js': 'cb34107dfd',
  './js/main.js': '11e43f1144',
  './js/parts.js': 'dd2a1257f2',
  './js/qr.js': 'c61efc47e9',
  './js/record.js': 'e824d0a5e7',
  './js/sample.js': '03bb748bb8',
  './js/screens/after.js': '7ebf68b3a3',
  './js/screens/bed.js': 'fb8cf75a4c',
  './js/screens/days.js': 'cfa055c43a',
  './js/screens/doctor.js': 'a2bb6f607a',
  './js/screens/more.js': '220ec18155',
  './js/screens/sleep.js': 'd96e668084',
  './js/screens/start.js': 'db0c704493',
  './js/screens/tell.js': 'c99fe37ff5',
  './js/screens/touch.js': 'c8fd6eaa16',
  './js/sensei.js': 'e9a064cf0c',
  './js/sheet.js': 'bf5c8b2f65',
  './js/store.js': 'e8da24ed86',
  './js/ui.js': '2f12fcf203',
  './js/vendor/jsqr.js': '7a7ade308f',
  './js/vendor/preact-htm.js': '5597aa9e5b',
  './js/vendor/qrcode.js': 'ea91d7118a',
  './js/version.js': '756c8a9939',
  './manifest.webmanifest': '3078068fef',
  './sensei/index.html': '34398a0ae0',
};
const PICTURES = 'karada-no-akari-img-8c0c0f8efd';
const PICTURE_FILES = {
  './img/back/all.webp': '03d3a69dd0',
  './img/back/back.webp': 'cf9baacbb8',
  './img/back/base.webp': '5138ec845a',
  './img/back/bladeL.webp': '1abd6fa5bf',
  './img/back/bladeR.webp': '4adeb0bdee',
  './img/back/hip.webp': 'f9f69e046f',
  './img/back/nape.webp': '9ff340b3eb',
  './img/back/neck.webp': '2626047912',
  './img/back/waist.webp': '3fa4fb2273',
  './img/bed/belly.webp': '9ba724a0b7',
  './img/bed/chest.webp': 'ee150852dc',
  './img/bed/hands.webp': '5ea2a01258',
  './img/bed/head.webp': 'cde6c0bc51',
  './img/bed/legL.webp': 'c5c2266ef8',
  './img/bed/legR.webp': '02c8ba7448',
  './img/bed/morning.webp': '1e37d532f5',
  './img/bed/night.webp': '514579827c',
  './img/bed/shoulderL.webp': '6ab9964398',
  './img/bed/shoulderR.webp': '3cd1fec118',
  './img/bed/throat.webp': 'e807de5e3d',
  './img/bed/warm.webp': '8c0b2c4e89',
  './img/desk.webp': '3055600d09',
  './img/front/all.webp': 'bc6544b63f',
  './img/front/base.webp': '42bf6708f4',
  './img/front/belly.webp': '3b29f0e48b',
  './img/front/chest.webp': 'a030d4e9cd',
  './img/front/hands.webp': '4a368a23fd',
  './img/front/head.webp': '804416c7a3',
  './img/front/legL.webp': 'f24fe48f5f',
  './img/front/legR.webp': 'b00c87da58',
  './img/front/shoulderL.webp': 'aee1aa6507',
  './img/front/shoulderR.webp': '2a7bd93238',
  './img/front/throat.webp': '992be75fac',
  './img/mini/back-back.webp': '607be5b0d7',
  './img/mini/back-base.webp': '3e62cb1547',
  './img/mini/back-bladeL.webp': '84c8c8e15b',
  './img/mini/back-bladeR.webp': '615664b479',
  './img/mini/back-hip.webp': '843fe51705',
  './img/mini/back-nape.webp': 'ee3f68fd0f',
  './img/mini/back-neck.webp': '74c3c33c9e',
  './img/mini/back-waist.webp': 'dd4cff12a1',
  './img/mini/front-base.webp': '0da4f6f084',
  './img/mini/front-belly.webp': '80e6864825',
  './img/mini/front-chest.webp': '75847b2f55',
  './img/mini/front-hands.webp': '954b47808c',
  './img/mini/front-head.webp': '82ed380b59',
  './img/mini/front-legL.webp': 'd83892f76f',
  './img/mini/front-legR.webp': 'e01e2684d1',
  './img/mini/front-shoulderL.webp': 'c28134f58a',
  './img/mini/front-shoulderR.webp': 'eef0863498',
  './img/mini/front-throat.webp': '1aaa20f1e7',
  './img/paper/back.webp': '7539a6d47e',
  './img/paper/belly.webp': 'e4471fa9ff',
  './img/paper/bladeL.webp': '243046531b',
  './img/paper/bladeR.webp': '8c8cd16548',
  './img/paper/chest.webp': '798b7140d6',
  './img/paper/hands.webp': 'bdaa7bc25d',
  './img/paper/head.webp': '4e481b6f04',
  './img/paper/hip.webp': '9a1c28b255',
  './img/paper/legL.webp': '30c49803c7',
  './img/paper/legR.webp': '2f92ebe00a',
  './img/paper/nape.webp': 'af38bd7b92',
  './img/paper/neck.webp': '951cf01c40',
  './img/paper/shoulderL.webp': '0a44f0ffbf',
  './img/paper/shoulderR.webp': '3d2ca37053',
  './img/paper/side-back.webp': '1e9ae409ea',
  './img/paper/side-front.webp': 'c4df2e27a7',
  './img/paper/throat.webp': '1f23fd96c5',
  './img/paper/waist.webp': 'd8ff865393',
  './img/room.png': '75f74c5c8b',
  './img/sleep/ball.webp': '90eb8c0a2e',
  './img/sleep/base.webp': 'd47e0fd509',
  './img/sleep/glow.webp': '71cc471c54',
  './img/turn/00.webp': '771c5fe279',
  './img/turn/01.webp': 'bd54af5aec',
  './img/turn/02.webp': '4f7f6f2458',
  './img/turn/03.webp': '91b10565be',
  './img/turn/04.webp': '99e5a8bb12',
  './img/turn/05.webp': '1c13b1a64d',
  './img/turn/06.webp': 'd51ced0b9f',
  './img/turn/07.webp': '9125b115de',
  './img/turn/08.webp': '415ec65016',
  './img/turn/09.webp': 'efd1e090ad',
  './img/turn/10.webp': 'a0b90bed69',
  './img/turn/11.webp': '204205f14f',
  './img/turn/12.webp': '4d0e527b92',
  './img/turn/13.webp': 'c5430563c8',
  './img/turn/14.webp': '93588b149d',
  './img/turn/15.webp': 'cc03257c00',
};
// </files>

const OURS = 'karada-no-akari-';
const href = (file) => new URL(file, self.registration.scope).href;

async function fingerprint(bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...hash.slice(0, 5)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Fetch what a cache does not hold yet, a few files at a time. Returns what could not be fetched. */
async function fill(name, files) {
  const cache = await caches.open(name);
  const have = new Set((await cache.keys()).map((req) => req.url));
  const queue = Object.keys(files).filter((file) => !have.has(href(file)));
  const missed = [];
  const work = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      try {
        // Past the browser's own cache, which may still hold the file of an earlier version.
        const res = await fetch(new Request(href(file), { cache: 'reload' }));
        if (!res.ok) throw new Error(String(res.status));
        const bytes = await res.arrayBuffer();
        if ((await fingerprint(bytes)) !== files[file]) throw new Error('not the expected version');
        await cache.put(href(file), new Response(bytes, { headers: { 'Content-Type': res.headers.get('Content-Type') || '' } }));
      } catch {
        missed.push(file);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  return missed;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const missed = await fill(APP, APP_FILES);
      if (missed.length) throw new Error(`missing: ${missed.join(', ')}`);
      // An update waits for its pictures. The very first time the app is ready as early as possible,
      // and the pictures follow: the page asks for a check as soon as this worker is active.
      if (self.registration.active) await fill(PICTURES, PICTURE_FILES);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Another app lives on the same address: only this app's own caches are ever deleted.
      const old = (await caches.keys()).filter((key) => key.startsWith(OURS) && key !== APP && key !== PICTURES);
      await Promise.all(old.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'check') event.waitUntil(Promise.all([fill(APP, APP_FILES), fill(PICTURES, PICTURE_FILES)]));
});

async function answer(req) {
  const url = new URL(req.url);
  const key = url.origin + (url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname);
  for (const name of [APP, PICTURES]) {
    const hit = await (await caches.open(name)).match(key);
    if (hit) return hit;
  }
  return fetch(req);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method === 'GET' && event.request.url.startsWith(self.registration.scope)) event.respondWith(answer(event.request));
});
