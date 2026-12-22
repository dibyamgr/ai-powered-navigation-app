import { useState } from 'react';

import type { LatLng } from '@app/contracts';

import { Button } from '../components/button';
import { StartPointPanel } from '../features/location/start-point-panel';
import { useStartPoint } from '../features/location/use-start-point';
import { MapSurface } from '../features/map/map-surface';
import { useSession } from '../features/session/use-session';

/** St. John's, Newfoundland and Labrador. */
const INITIAL_CENTER: LatLng = { lat: 47.5615, lng: -52.7126 };

export function App() {
  const start = useStartPoint();
  const session = useSession();
  const [center, setCenter] = useState(INITIAL_CENTER);
  const [isPicking, setIsPicking] = useState(false);

  // Follow a newly acquired device position while leaving later panning to the user.
  const [followedPoint, setFollowedPoint] = useState(start.point);
  if (start.point !== followedPoint) {
    setFollowedPoint(start.point);
    if (start.point) setCenter(start.point.location);
  }

  return (
    <div className="flex h-dvh flex-col-reverse md:flex-row">
      <main className="max-h-[55dvh] overflow-y-auto p-5 md:max-h-none md:w-96 md:shrink-0 md:p-7">
        <h1 className="mb-6 text-2xl font-bold tracking-tight">Plan a trip</h1>
        {session.isError && (
          <div role="alert" className="border-signal mb-6 space-y-3 border-l-4 pl-3 text-sm">
            <p>
              The trip service is not responding. You can still set your start point while it
              reconnects.
            </p>
            <Button
              variant="secondary"
              disabled={session.isFetching}
              onClick={() => void session.refetch()}
            >
              Try again
            </Button>
          </div>
        )}
        <StartPointPanel
          point={start.point}
          request={start.request}
          isPicking={isPicking}
          onUseDevice={start.requestDeviceLocation}
          onStartPicking={() => {
            setIsPicking(true);
          }}
          onConfirmPick={() => {
            start.chooseManually(center);
            setIsPicking(false);
          }}
          onCancelPick={() => {
            setIsPicking(false);
          }}
        />
      </main>
      <section aria-label="Map" className="min-h-0 flex-1">
        <MapSurface
          center={center}
          start={start.point?.location}
          isPicking={isPicking}
          onCenterChange={setCenter}
        />
      </section>
    </div>
  );
}
