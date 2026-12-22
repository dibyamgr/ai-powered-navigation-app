import { Crosshair, LocateFixed } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '../../components/button';
import type { LocationFailure, StartPoint, StartPointState } from './start-point';

const FAILURE_MESSAGES: Record<LocationFailure, string> = {
  denied:
    'Location access is off for this site. Search for your start or choose it on the map, or allow access in your browser settings and reload.',
  unavailable: 'Your device could not determine its location. Choose your start on the map.',
  timeout: 'Finding your location took too long. Try again or choose your start on the map.',
};

interface StartPointPanelProps extends StartPointState {
  isPicking: boolean;
  onUseDevice: () => void;
  onStartPicking: () => void;
  onConfirmPick: () => void;
  onCancelPick: () => void;
  /** Address search, offered alongside the device and map options. */
  search: ReactNode;
}

export function StartPointPanel({
  point,
  request,
  isPicking,
  onUseDevice,
  onStartPicking,
  onConfirmPick,
  onCancelPick,
  search,
}: StartPointPanelProps) {
  const isPending = request.status === 'pending';
  const failure = request.status === 'failed' ? request.reason : undefined;

  return (
    <section aria-labelledby="start-heading" className="space-y-4">
      <h2 id="start-heading" className="text-lg font-semibold">
        Where are you starting?
      </h2>

      <div role="status" className="space-y-2 text-sm">
        {isPending && <p>Finding your location…</p>}
        {failure && <p className="border-signal border-l-4 pl-3">{FAILURE_MESSAGES[failure]}</p>}
        {point && !isPicking && <StartSummary point={point} />}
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
          {search}
          {!point && !failure && (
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

function StartSummary({ point }: { point: StartPoint }) {
  if (point.source === 'place') {
    return (
      <div className="bg-shoal rounded-md p-3">
        <p className="font-semibold">{point.place.name}</p>
        <p>{point.place.address}</p>
      </div>
    );
  }
  const { lat, lng } = point.location;
  return (
    <div className="bg-shoal rounded-md p-3">
      <p className="font-semibold">
        {point.source === 'device' ? 'Your current location' : 'Point chosen on the map'}
      </p>
      <p className="tabular-nums">
        {lat.toFixed(4)}, {lng.toFixed(4)}
      </p>
      {point.source === 'device' && <p>Accurate to about {Math.round(point.accuracyMeters)} m</p>}
    </div>
  );
}
