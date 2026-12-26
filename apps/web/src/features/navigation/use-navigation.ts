import { useEffect, useState, useSyncExternalStore } from 'react';

import { fetchRoute } from '../trip/use-trip-planner';
import { keepActiveTrip } from './active-trip';
import { NavigationSession } from './navigation-session';
import type { NavigationState } from './navigation-state';

const isMotionReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useNavigationSession(): NavigationSession {
  const [session] = useState(() => new NavigationSession(fetchRoute, isMotionReduced));
  useEffect(() => {
    const stopKeeping = keepActiveTrip(session);
    return () => {
      stopKeeping();
      session.end();
    };
  }, [session]);
  return session;
}

/** Redraws the component only when the selected value changes, not with every position. */
export const useNavigationState = <T>(
  session: NavigationSession,
  select: (state: NavigationState | undefined) => T,
): T => useSyncExternalStore(session.subscribe, () => select(session.getState()));
