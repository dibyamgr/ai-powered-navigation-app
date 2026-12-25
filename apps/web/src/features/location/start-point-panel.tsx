import { Crosshair, LocateFixed } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '../../components/button';
import type { LocationFailure, StartPointState } from './start-point';

const FAILURE_MESSAGES: Record<LocationFailure, string> = {
  denied:
    'Location access is off for this site. Search for your start or choose it on the map, or allow access in your browser settings and reload.',
  unavailable: 'Your device could not determine its location. Choose your start on the map.',
  timeout: 'Finding your location took too long. Try again or choose your start on the map.',
};

interface StartPointPanelProps {
  request: StartPointState['request'];
  isPicking: boolean;
  onUseDevice: () => void;
  onStartPicking: () => void;
  onConfirmPick: () => void;
  onCancelPick: () => void;
  /** Saved places and address search, offered alongside the device and map options. */
  places: ReactNode;
}

export function StartPointPanel({
  request,
  isPicking,
  onUseDevice,
  onStartPicking,
  onConfirmPick,
  onCancelPick,
  places,
}: StartPointPanelProps) {
  const isPending = request.status === 'pending';
  const failure = request.status === 'failed' ? request.reason : undefined;

  return (
    <section aria-label="Start point" className="space-y-3">
      <div role="status" className="space-y-2 text-sm empty:hidden">
        {isPending && <p>Finding your location…</p>}
        {failure && <p className="border-alert border-l-4 pl-3">{FAILURE_MESSAGES[failure]}</p>}
        {isPicking && <p>Move the map until the crosshair is on your start point.</p>}
      </div>

      {isPicking ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={onConfirmPick}>Set start here</Button>
          <Button variant="secondary" onClick={onCancelPick}>
            Cancel
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {failure !== 'denied' && (
              <Button onClick={onUseDevice} disabled={isPending}>
                <LocateFixed aria-hidden size={18} />
                Use my location
              </Button>
            )}
            <Button variant="secondary" onClick={onStartPicking}>
              <Crosshair aria-hidden size={18} />
              Choose on map
            </Button>
          </div>
          {places}
          {!failure && (
            <p className="text-ink-soft text-sm">
              Your location is used to plan routes from where you are. Your browser will ask for
              permission first.
            </p>
          )}
        </>
      )}
    </section>
  );
}
