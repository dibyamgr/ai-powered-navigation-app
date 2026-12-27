import { useEffect } from 'react';

/** Stops the screen from locking by itself, where the browser allows it. */
export function useScreenAwake(isActive: boolean): void {
  useEffect(() => {
    // Absent in older browsers, although the DOM types declare it as always present.
    if (!isActive || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let isOver = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (isOver) await granted.release();
        else lock = granted;
      } catch {
        // Refused, for example in battery saver mode. The screen then locks as usual.
      }
    };
    const onVisibilityChange = () => void request();
    void request();
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void lock?.release();
    };
  }, [isActive]);
}
