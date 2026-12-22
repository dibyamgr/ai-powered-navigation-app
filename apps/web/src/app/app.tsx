import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { LatLng, RoutePlan, TripSummary } from '@app/contracts';

import { Button } from '../components/button';
import { ErrorNotice } from '../components/error-notice';
import { StartPointPanel } from '../features/location/start-point-panel';
import { useStartPoint } from '../features/location/use-start-point';
import { MapSurface } from '../features/map/map-surface';
import { fit } from '../features/map/schematic-map';
import { GoogleAttribution, PlaceSearch } from '../features/places/place-search';
import { SaveTripForm } from '../features/saved-trips/save-trip-form';
import { SavedTripsPanel } from '../features/saved-trips/saved-trips-panel';
import { fetchTrip } from '../features/saved-trips/use-saved-trips';
import { useSession } from '../features/session/use-session';
import { MAX_PLACES } from '../features/trip/draft-stops';
import { StopList } from '../features/trip/stop-list';
import { useTripPlanner } from '../features/trip/use-trip-planner';
import { formatDistance, formatDuration, formatTime } from '../lib/format';

/** St. John's, Newfoundland and Labrador. */
const INITIAL_CENTER: LatLng = { lat: 47.5615, lng: -52.7126 };

export function App() {
  const start = useStartPoint();
  const session = useSession();
  const planner = useTripPlanner(start.point);
  const [center, setCenter] = useState(INITIAL_CENTER);
  const [isPicking, setIsPicking] = useState(false);

  // Follow a newly acquired device position while leaving later panning to the user.
  const [followedPoint, setFollowedPoint] = useState(start.point);
  if (start.point !== followedPoint) {
    setFollowedPoint(start.point);
    if (start.point) setCenter(start.point.location);
  }

  const showRoute = (route: RoutePlan) => {
    const view = fit(route.path);
    if (view) setCenter(view.center);
  };

  const opening = useMutation({
    mutationFn: async ({ id }: TripSummary) => {
      const { origin, stops } = (await fetchTrip(id)).route;
      // A saved device position is a past location, so it returns as a chosen point.
      return planner.planRoute({
        origin: origin.source === 'device' ? { ...origin, source: 'manual' } : origin,
        stops,
      });
    },
    onSuccess: (route) => {
      const { location, place } = route.origin;
      start.choose(place ? { source: 'place', location, place } : { source: 'manual', location });
      planner.dispatch({ type: 'replaced', stops: route.stops });
      showRoute(route);
    },
  });

  const near = start.point?.location ?? center;
  const { stops, route, request } = planner;
  const sources = [
    ...stops.map((stop) => stop.place.source),
    start.point?.source === 'place' ? start.point.place.source : undefined,
  ];

  return (
    <div className="flex h-dvh flex-col-reverse md:flex-row">
      <main className="max-h-[55dvh] space-y-8 overflow-y-auto p-5 md:max-h-none md:w-[26rem] md:shrink-0 md:p-7">
        <h1 className="text-2xl font-bold tracking-tight">Plan a trip</h1>
        {session.isError && (
          <div role="alert" className="border-signal space-y-3 border-l-4 pl-3 text-sm">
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
        {sources.includes('fake') && (
          <p className="bg-shoal rounded-md p-3 text-sm">
            Sample data: these places are invented and travel times are estimates.
          </p>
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
            start.choose({ source: 'manual', location: center });
            setIsPicking(false);
          }}
          onCancelPick={() => {
            setIsPicking(false);
          }}
          search={
            <PlaceSearch
              label="Or search for a start"
              selectLabel="Start at"
              near={near}
              onSelect={(place) => {
                start.choose({ source: 'place', location: place.location, place });
              }}
            />
          }
        />

        <section aria-labelledby="stops-heading" className="space-y-4">
          <h2 id="stops-heading" className="text-lg font-semibold">
            Where are you going?
          </h2>
          {stops.length > 0 && <StopList stops={stops} route={route} dispatch={planner.dispatch} />}
          {stops.length < MAX_PLACES ? (
            <PlaceSearch
              label={stops.length === 0 ? 'Search for a place' : 'Add another place'}
              selectLabel="Add"
              near={near}
              showCategories
              onSelect={(place, category) => {
                planner.dispatch({ type: 'added', place, category });
              }}
            />
          ) : (
            <p className="text-sm">This trip has the most places allowed ({MAX_PLACES}).</p>
          )}

          {stops.length > 0 && !start.point && (
            <p className="text-sm">Set your start point to see the route.</p>
          )}
          {request && !route && (
            <Button
              disabled={planner.isPlanning}
              onClick={() => {
                planner.planRoute(request).then(showRoute, () => {
                  // The planner exposes the failure, which is rendered below.
                });
              }}
            >
              {planner.isPlanning ? 'Finding a route…' : 'Show route'}
            </Button>
          )}
          {planner.error && <ErrorNotice error={planner.error} />}
          {route && request && (
            <>
              <RouteSummary route={route} />
              <SaveTripForm key={JSON.stringify(request)} request={request} />
            </>
          )}
          {sources.includes('google') && <GoogleAttribution />}
        </section>

        {opening.error && <ErrorNotice error={opening.error} />}
        <SavedTripsPanel
          hasSession={session.isSuccess}
          isOpening={opening.isPending}
          onOpen={opening.mutate}
        />
      </main>
      <section aria-label="Map" className="min-h-0 flex-1">
        <MapSurface
          center={center}
          start={start.point?.location}
          stops={stops.map(({ id, place }) => ({ id, name: place.name, location: place.location }))}
          route={route}
          isPicking={isPicking}
          hasGoogleContent={sources.includes('google')}
          onCenterChange={setCenter}
        />
      </section>
    </div>
  );
}

function RouteSummary({ route }: { route: RoutePlan }) {
  const arriveAt = route.legs.at(-1)?.arriveAt;
  const visitSeconds = route.totalSeconds - route.travelSeconds;
  return (
    <div role="status" className="bg-ink text-paper rounded-md p-4 tabular-nums">
      <p className="text-xl font-bold">
        {arriveAt && `Arrive ${formatTime(arriveAt)}`}, {formatDuration(route.totalSeconds)}
      </p>
      <p className="text-sm">
        {formatDistance(route.distanceMeters)}, {formatDuration(route.travelSeconds)} driving
        {visitSeconds > 0 && `, ${formatDuration(visitSeconds)} at stops`}, if you leave now
      </p>
    </div>
  );
}
