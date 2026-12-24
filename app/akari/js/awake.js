// Keeps the screen on while a lantern is by the bed, or a code is held up to a camera.

import { useEffect, useState } from './vendor/preact-htm.js';

/** 'on' while the phone agrees to stay awake, 'off' when it cannot or will not. */
export function useAwake() {
  const [state, setState] = useState('asking');
  useEffect(() => {
    let lock = null;
    let over = false;
    const ask = async () => {
      if (over || document.hidden || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (over) lock.release().catch(() => {});
        else setState('on');
      } catch {
        if (!over) setState('off');
      }
    };
    ask();
    // The phone lets go whenever the app is left, so ask again on the way back, and at a touch.
    document.addEventListener('visibilitychange', ask);
    document.addEventListener('pointerup', ask);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      document.removeEventListener('pointerup', ask);
      if (lock) lock.release().catch(() => {});
    };
  }, []);
  return state;
}
