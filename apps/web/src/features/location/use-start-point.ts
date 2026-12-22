import { useReducer } from 'react';

import type { LatLng } from '@app/contracts';

import { initialStartPointState, startPointReducer } from './start-point';
import type { LocationFailure } from './start-point';

const LOCATION_TIMEOUT_MS = 10_000;
const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

function failureReason(code: number): LocationFailure {
  if (code === PERMISSION_DENIED) return 'denied';
  return code === TIMEOUT ? 'timeout' : 'unavailable';
}

export function useStartPoint() {
  const [state, dispatch] = useReducer(startPointReducer, initialStartPointState);

  const requestDeviceLocation = () => {
    dispatch({ type: 'requested' });
    // Absent on insecure origins, although the DOM types declare it as always present.
    if (!('geolocation' in navigator)) {
      dispatch({ type: 'failed', reason: 'unavailable' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        dispatch({
          type: 'located',
          location: { lat: coords.latitude, lng: coords.longitude },
          accuracyMeters: coords.accuracy,
        });
      },
      ({ code }) => {
        dispatch({ type: 'failed', reason: failureReason(code) });
      },
      { enableHighAccuracy: true, timeout: LOCATION_TIMEOUT_MS, maximumAge: 60_000 },
    );
  };

  const chooseManually = (location: LatLng) => {
    dispatch({ type: 'chosen', location });
  };

  return { ...state, requestDeviceLocation, chooseManually };
}
