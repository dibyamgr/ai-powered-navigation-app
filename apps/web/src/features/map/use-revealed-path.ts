import { useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

const REVEAL_MS = 900;

/** Grows a new route from its start, which shows the direction of travel. */
export function useRevealedPath<T>(path: T[]): T[] {
  const isMotionReduced = useReducedMotion();
  const [progress, setProgress] = useState({ path, share: 0 });

  useEffect(() => {
    if (isMotionReduced) return;
    let frame = 0;
    let startedAt: number | undefined;
    const step = (time: number) => {
      startedAt ??= time;
      const elapsed = Math.min(1, (time - startedAt) / REVEAL_MS);
      setProgress({ path, share: 1 - (1 - elapsed) ** 3 });
      if (elapsed < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [path, isMotionReduced]);

  if (isMotionReduced) return path;
  const share = progress.path === path ? progress.share : 0;
  return path.slice(0, Math.max(1, Math.ceil(path.length * share)));
}
