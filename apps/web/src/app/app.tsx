import { useMutation } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { useCallback, useMemo, useRef, useState } from 'react';

import type { LatLng, RoutePlan, TripSummary } from '@app/contracts';

import { Button } from '../components/button';
import { ErrorNotice } from '../components/error-notice';
import { AssistantPanel } from '../features/assistant/assistant-panel';
import { useAssistant } from '../features/assistant/use-assistant';
import { StartPointPanel } from '../features/location/start-point-panel';
import { StartRow } from '../features/location/start-row';
import { useStartPoint } from '../features/location/use-start-point';
import { MapSurface } from '../features/map/map-surface';
import { NavigationPanel } from '../features/navigation/navigation-panel';
import { useNavigationSession, useNavigationState } from '../features/navigation/use-navigation';
import { GoogleAttribution, PlaceSearch } from '../features/places/place-search';
import { SaveTripForm } from '../features/saved-trips/save-trip-form';
import { SavedTripsPanel } from '../features/saved-trips/saved-trips-panel';
import { fetchTrip } from '../features/saved-trips/use-saved-trips';
import { useSession } from '../features/session/use-session';
import { DeadlineField } from '../features/trip/deadline-field';
import { DeadlineOptions, DeadlineStatus } from '../features/trip/deadline-notice';
import type { TripRevision } from '../features/trip/deadline-notice';
import { MAX_PLACES } from '../features/trip/draft-stops';
import { RouteSummary } from '../features/trip/route-summary';
import { StopList } from '../features/trip/stop-list';
import { useTripPlanner } from '../features/trip/use-trip-planner';
import { ApiRequestError } from '../lib/api-client';

/** St. John's, Newfoundland and Labrador. */
const INITIAL_CENTER: LatLng = { lat: 47.5615, lng: -52.7126 };

const SAMPLE_TRIP_MESSAGE =
  'This trip uses invented sample places, so it cannot be opened with Google Maps. You can delete it.';

type View = 'plan' | 'saved';
const VIEWS: { view: View; label: string }[] = [
  { view: 'plan', label: 'Plan a trip' },
  { view: 'saved', label: 'Saved trips' },
];

/** Brings the choices for a late trip into view when they appear. */
const scrollIntoView = (element: HTMLElement | null) => {
  element?.scrollIntoView({ block: 'nearest' });
};

export function App() {
  const start = useStartPoint();
  const session = useSession();
  const planner = useTripPlanner(start.point);
  const [view, setView] = useState<View>('plan');
  // Kept outside React state, because the map reports its centre on every frame while it moves.
  const mapCenter = useRef(INITIAL_CENTER);
  const trackCenter = useCallback((center: LatLng) => {
    mapCenter.current = center;
  }, []);
  const [isPicking, setIsPicking] = useState(false);
  const [isEditingStart, setIsEditingStart] = useState(false);

  const [followedPoint, setFollowedPoint] = useState(start.point);
  if (start.point !== followedPoint) {
    setFollowedPoint(start.point);
    setIsEditingStart(false);
  }

  const opening = useMutation({
    mutationFn: async ({ id }: TripSummary) => {
      const { source, route: saved } = await fetchTrip(id);
      const { origin, stops } = saved;
      // A saved device position is a past location, so it returns as a chosen point.
      try {
        return await planner.planRoute({
          origin: origin.source === 'device' ? { ...origin, source: 'manual' } : origin,
          stops,
        });
      } catch (error) {
        const isSampleTrip =
          source === 'fake' && error instanceof ApiRequestError && error.code === 'PLACE_NOT_FOUND';
        throw isSampleTrip ? new Error(SAMPLE_TRIP_MESSAGE) : error;
      }
    },
    onSuccess: (route) => {
      const { location, place } = route.origin;
      start.choose(place ? { source: 'place', location, place } : { source: 'manual', location });
      planner.dispatch({ type: 'replaced', stops: route.stops });
      planner.setArriveBy(undefined);
      setView('plan');
    },
  });

  const getNear = () => start.point?.location ?? mapCenter.current;
  const { stops, route, request } = planner;
  const isLate = route?.deadline !== undefined && route.deadline.slackSeconds < 0;
  const assistant = useAssistant({
    start: start.point,
    stops,
    arriveBy: planner.arriveBy,
    getNear,
  });

  // Hides the actions of the current trip while its replacement awaits a decision.
  const isReviewing = assistant.reply?.type === 'proposal';

  /** Uses the start of a proposal, which is the current one unless the request named a place. */
  const adoptStart = (proposed: RoutePlan) => {
    const { location, place } = proposed.origin;
    const from = place ? { source: 'place' as const, location, place } : start.point;
    if (from && from !== start.point) start.choose(from);
    return from;
  };
  const acceptProposal = (proposed: RoutePlan) => {
    const from = adoptStart(proposed);
    if (!from) return;
    planner.adoptRoute(from, proposed);
    assistant.dismiss();
  };
  const reviseTrip = (current: RoutePlan, revision: TripRevision) => {
    const from = adoptStart(current);
    if (!from) return;
    planner.reviseRoute(from, current, revision);
    assistant.dismiss();
  };

  const navigation = useNavigationSession();
  const driveRoute = useNavigationState(navigation, (state) => state?.route);
  const stopIndex = useNavigationState(navigation, (state) => state?.stopIndex ?? 0);
  const passedStops = useNavigationState(navigation, (state) => state?.passedStops ?? 0);

  /** Returns to planning with the current position and the stops that are still ahead. */
  const changeTrip = () => {
    const drive = navigation.getState();
    if (!drive) return;
    const { fix } = drive;
    if (fix) {
      start.choose(
        drive.isSimulated
          ? { source: 'manual', location: fix.location }
          : { source: 'device', ...fix },
      );
    }
    const ahead = drive.status === 'visiting' ? drive.stopIndex + 1 : drive.stopIndex;
    planner.dispatch({ type: 'replaced', stops: drive.route.stops.slice(ahead) });
    navigation.end();
  };

  const mapStops = useMemo(
    () =>
      driveRoute
        ? driveRoute.stops.slice(stopIndex).map(({ place }, offset) => {
            const index = passedStops + stopIndex + offset;
            return { id: `${index}`, index, name: place.name, location: place.location };
          })
        : stops.map(({ id, place }, index) => ({
            id,
            index,
            name: place.name,
            location: place.location,
          })),
    [driveRoute, stopIndex, passedStops, stops],
  );

  const sources = [
    ...stops.map((stop) => stop.place.source),
    start.point?.source === 'place' ? start.point.place.source : undefined,
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex h-dvh flex-col-reverse md:block">
        {/* On wide screens the gap below the panel keeps the map provider's logo visible. */}
        <main className="bg-surface shadow-panel z-10 flex max-h-[62dvh] flex-col md:absolute md:top-4 md:bottom-10 md:left-4 md:max-h-none md:w-[26rem] md:rounded-2xl">
          <h1 className="sr-only">Trip planner</h1>
          {driveRoute ? (
            <NavigationPanel session={navigation} onChangeTrip={changeTrip} />
          ) : (
            <>
              <nav aria-label="Views" className="border-line flex shrink-0 gap-6 border-b px-5">
                {VIEWS.map(({ view: target, label }) => (
                  <button
                    key={target}
                    type="button"
                    aria-current={view === target ? 'page' : undefined}
                    onClick={() => {
                      setView(target);
                    }}
                    className="text-ink-soft hover:text-ink aria-[current=page]:border-route aria-[current=page]:text-ink -mb-px min-h-14 border-b-[3px] border-transparent pt-1 font-bold transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </nav>

              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
                {session.isError && (
                  <div role="alert" className="border-alert space-y-3 border-l-4 pl-3 text-sm">
                    <p>
                      The trip service is not responding. You can still set your start point while
                      it reconnects.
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

                {view === 'saved' ? (
                  <>
                    {opening.error && <ErrorNotice error={opening.error} />}
                    <SavedTripsPanel
                      hasSession={session.isSuccess}
                      isOpening={opening.isPending}
                      onOpen={opening.mutate}
                    />
                  </>
                ) : (
                  <>
                    {sources.includes('fake') && (
                      <p className="bg-mist rounded-lg p-3 text-sm">
                        Sample data: these places are invented and travel times are estimates.
                      </p>
                    )}
                    {!isPicking && (
                      <AssistantPanel
                        assistant={assistant}
                        hasStart={start.point !== undefined}
                        hasStops={stops.length > 0}
                        onAccept={acceptProposal}
                        onRevise={reviseTrip}
                        onAddPlace={(place) => {
                          planner.dispatch({ type: 'added', place, category: 'other' });
                        }}
                      />
                    )}
                    <div className={isPicking ? undefined : 'border-line border-t pt-5'}>
                      <StartRow
                        point={start.point}
                        route={route}
                        hasStops={stops.length > 0}
                        isEditing={isEditingStart || isPicking}
                        onEdit={() => {
                          setIsEditingStart(true);
                        }}
                        onCancelEdit={() => {
                          setIsEditingStart(false);
                          setIsPicking(false);
                        }}
                        editor={
                          <StartPointPanel
                            request={start.request}
                            isPicking={isPicking}
                            onUseDevice={start.requestDeviceLocation}
                            onStartPicking={() => {
                              setIsPicking(true);
                            }}
                            onConfirmPick={() => {
                              start.choose({ source: 'manual', location: mapCenter.current });
                              setIsPicking(false);
                            }}
                            onCancelPick={() => {
                              setIsPicking(false);
                            }}
                            search={
                              <PlaceSearch
                                label="Or search for a start"
                                selectLabel="Start at"
                                getNear={getNear}
                                onSelect={(place) => {
                                  start.choose({
                                    source: 'place',
                                    location: place.location,
                                    place,
                                  });
                                }}
                              />
                            }
                          />
                        }
                      />
                      <StopList stops={stops} route={route} dispatch={planner.dispatch} />
                    </div>
                    {!isPicking && stops.length > 0 && (
                      <section aria-label="Arrival time" className="space-y-3">
                        <DeadlineField arriveBy={planner.arriveBy} onChange={planner.setArriveBy} />
                        {isLate && !isReviewing && (
                          <div ref={scrollIntoView}>
                            <DeadlineOptions
                              route={route}
                              isDisabled={planner.isPlanning}
                              onRevise={(revision) => {
                                reviseTrip(route, revision);
                              }}
                            />
                          </div>
                        )}
                      </section>
                    )}

                    {!isPicking && (
                      <section aria-label="Add places" className="border-line border-t pt-5">
                        {stops.length < MAX_PLACES ? (
                          <PlaceSearch
                            label={
                              stops.length === 0 ? 'Where are you going?' : 'Add another place'
                            }
                            selectLabel="Add"
                            getNear={getNear}
                            showCategories
                            onSelect={(place, category) => {
                              planner.dispatch({ type: 'added', place, category });
                            }}
                          />
                        ) : (
                          <p className="text-sm">
                            This trip has the most places allowed ({MAX_PLACES}).
                          </p>
                        )}
                      </section>
                    )}
                    {sources.includes('google') && <GoogleAttribution />}
                  </>
                )}
              </div>

              {view === 'plan' && !isPicking && !isReviewing && stops.length > 0 && (
                <footer className="border-line shrink-0 space-y-3 border-t p-5">
                  {!start.point && (
                    <p className="text-sm">Set your start point to see the route.</p>
                  )}
                  {planner.error && <ErrorNotice error={planner.error} />}
                  {request && !route && (
                    <Button
                      className="w-full"
                      disabled={planner.isPlanning}
                      onClick={() => {
                        // A failure is held by the planner and shown above.
                        planner.planRoute(request).catch(() => undefined);
                      }}
                    >
                      {planner.isPlanning ? 'Finding a route…' : 'Show route'}
                    </Button>
                  )}
                  {route && request && (
                    <>
                      <RouteSummary route={route} />
                      {route.deadline && <DeadlineStatus {...route.deadline} />}
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          onClick={() => {
                            navigation.start(route);
                          }}
                        >
                          Start navigation
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            navigation.simulate(route);
                          }}
                        >
                          Simulate drive
                        </Button>
                      </div>
                      <SaveTripForm key={JSON.stringify(request)} request={request} />
                    </>
                  )}
                </footer>
              )}
            </>
          )}
        </main>

        <section aria-label="Map" className="min-h-0 flex-1 md:absolute md:inset-0">
          <MapSurface
            initialCenter={INITIAL_CENTER}
            start={driveRoute ? undefined : start.point?.location}
            stops={mapStops}
            route={driveRoute ?? route}
            vehicle={driveRoute && navigation.vehicle}
            isPicking={isPicking}
            hasGoogleContent={sources.includes('google')}
            onCenterChange={trackCenter}
          />
        </section>
      </div>
    </MotionConfig>
  );
}
