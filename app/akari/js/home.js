// Putting the app on the home screen. On an iPhone this also protects the record: Safari may delete
// what a page has stored after seven days of use without a visit, but not for home screen apps.

const ua = navigator.userAgent;
export const isIPhone = () => /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** Inside another app (LINE, Instagram and so on), where there is no home screen button. */
export const isInsideApp = () => /Line\/|FBAN|FBAV|Instagram|Twitter/.test(ua);
export const needsHomeScreen = () => isIPhone() && !isInstalled();

let offer = null;
const watching = new Set();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e;
  watching.forEach((fn) => fn());
});
window.addEventListener('appinstalled', () => {
  offer = null;
  watching.forEach((fn) => fn());
});

/** Android and desktop browsers hand over a button that installs the app. */
export const canInstall = () => Boolean(offer) && !isInstalled();
export function onInstallable(fn) {
  watching.add(fn);
  return () => watching.delete(fn);
}
export async function install() {
  if (!offer) return;
  offer.prompt();
  await offer.userChoice.catch(() => {});
  offer = null;
  watching.forEach((fn) => fn());
}
