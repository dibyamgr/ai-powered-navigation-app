import { useMutation } from '@tanstack/react-query';
import { RotateCcw, Undo2, X } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { useCallback, useMemo, useRef, useState } from 'react';

import type { LatLng, Place, RoutePlan, StopCategory, TripSummary } from '@app/contracts';

import { Button } from '../components/button';
import { ErrorNotice } from '../components/error-notice';
import { PanelToggle } from '../components/panel-toggle';
import { AssistantPanel } from '../features/assistant/assistant-panel';
import { useAssistant } from '../features/assistant/use-assistant';
import { NotesPanel } from '../features/notes/notes-panel';
import { StartPointPanel } from '../features/location/start-point-panel';
import { StartRow } from '../features/location/start-row';
import { useAddress } from '../features/location/use-address';
import { useStartPoint } from '../features/location/use-start-point';
import { MapCard, StopCard } from '../features/map/map-card';
import { MapSurface } from '../features/map/map-surface';
import type { MapSelection } from '../features/map/use-map-selection';
import { forgetActiveTrip, readActiveTrip } from '../features/navigation/active-trip';
import { MapOverlay } from '../features/navigation/map-overlay';
import { NavigationPanel } from '../features/navigation/navigation-panel';
import { ResumeTrip } from '../features/navigation/resume-trip';
import { useNavigationSession, useNavigationState } from '../features/navigation/use-navigation';
import { useScreenAwake } from '../features/navigation/use-screen-awake';
import { GoogleAttribution } from '../features/places/place-facts';
import { PlaceSearch } from '../features/places/place-search';
import { PreviewPanel } from '../features/preview/preview-panel';
import { TripTour } from '../features/preview/trip-tour';
import { SavedPlaceChips } from '../features/saved-places/saved-place-chips';
import { SavedPlacesPanel } from '../features/saved-places/saved-places-panel';
import { useSavedPlaces, useSavePlace } from '../features/saved-places/use-saved-places';
import { SaveTripForm } from '../features/saved-trips/save-trip-form';
import { SavedTripsPanel } from '../features/saved-trips/saved-trips-panel';
import { fetchTrip } from '../features/saved-trips/use-saved-trips';
import { YourData } from '../features/saved-trips/your-data';
import { useSession } from '../features/session/use-session';
import { DeadlineOptions, DeadlineStatus } from '../features/trip/deadline-notice';
import type { TripRevision } from '../features/trip/deadline-notice';
import { MAX_PLACES } from '../features/trip/draft-stops';
import type { TripSettings } from '../features/trip/draft-stops';
import { OutdatedTimes, RouteSummary } from '../features/trip/route-summary';
import { StopList } from '../features/trip/stop-list';
import { TripOptions } from '../features/trip/trip-options';
import { useTraveller } from '../features/traveller/use-traveller';
import { useTripPlanner } from '../features/trip/use-trip-planner';
import { ApiRequestError } from '../lib/api-client';
import { formatTime } from '../lib/format';
import { AppHeader } from './app-header';
import type { Stage } from './app-header';

/** St. John's, Newfoundland and Labrador. */
const INITIAL_CENTER: LatLng = { lat: 47.5615, lng: -52.7126 };

const SAMPLE_TRIP_MESSAGE =
  'This trip uses invented sample places, so it cannot be opened with Google Maps. You can delete it.';

/** Brings the choices for a late trip into view when they appear. */
const scrollIntoView = (element: HTMLElement | null) => {
  element?.scrollIntoView({ block: 'nearest' });
};

export function App() {
  const start = useStartPoint();
  const session = useSession();
  const planner = useTripPlanner(start.point);
  const [view, setView] = useState<'plan' | 'saved'>('plan');
  /** Set while the planned route is being previewed. */
  const [tour, setTour] = useState<TripTour>();
  // Kept outside React state, because the map reports its centre on every frame while it moves.
  const mapCenter = useRef(INITIAL_CENTER);
  const trackCenter = useCallback((center: LatLng) => {
    mapCenter.current = center;
  }, []);
  const people = useTraveller();
  const address = useAddress(start.point?.source === 'place' ? undefined : start.point?.location);
  const savedPlaces = useSavedPlaces(session.isSuccess).data?.places ?? [];
  const savingHome = useSavePlace();
  const [selection, setSelection] = useState<MapSelection | { type: 'stop'; id: string }>();
  const selectStop = useCallback((id: string) => {
    setSelection({ type: 'stop', id });
  }, []);
  const [pointedStopId, setPointedStopId] = useState<string>();
  const [focus, setFocus] = useState<{ location: LatLng }>();
  const [isPicking, setIsPicking] = useState(false);
  const [isEditingStart, setIsEditingStart] = useState(false);
  /** A trip that was under way when the page was last closed. */
  const [unfinishedTrip, setUnfinishedTrip] = useState(readActiveTrip);
  /** Choices made with the toggle on phones. */
  const [compactStages, setCompactStages] = useState<Partial<Record<Stage, boolean>>>({});

  const [followedPoint, setFollowedPoint] = useState(start.point);
  if (start.point !== followedPoint) {
    setFollowedPoint(start.point);
    setIsEditingStart(false);
  }

  const opening = useMutation({
    mutationFn: async ({ id }: TripSummary) => {
      const { source, route: saved } = await fetchTrip(id);
      const { origin, stops, mode } = saved;
      // A saved device position is a past location, so it returns as a chosen point.
      try {
        return await planner.planRoute({
          origin: origin.source === 'device' ? { ...origin, source: 'manual' } : origin,
          stops,
          mode,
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
      planner.replaceStops(route.stops);
      planner.setTiming({});
      planner.setMode(route.mode);
      setView('plan');
    },
  });

  const getNear = () => start.point?.location ?? mapCenter.current;
  const { stops, route, request } = planner;
  const isLate = route?.deadline !== undefined && route.deadline.slackSeconds < 0;
  const assistant = useAssistant({
    start: start.point,
    stops,
    settings: { timing: planner.timing, mode: planner.mode },
    getNear,
  });

  // Hides the actions of the current trip while its replacement awaits a decision.
  const isReviewing = assistant.reply?.type === 'proposal';
  const isAskingForTime = assistant.reply?.type === 'question' && assistant.reply.about === 'time';

  /** The controls act on what is being discussed: a suggestion, an open question or the trip. */
  const changeSettings = (next: TripSettings) => {
    // An answer is kept even if planning needs more details afterwards. A suggestion may still be
    // declined, so the trip behind it stays as it is.
    if (!isReviewing) planner.changeSettings(next);
    if (isReviewing || isAskingForTime) assistant.changeSettings(next);
  };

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

  const isDriving = useNavigationState(navigation, (state) => state?.status === 'driving');
  useScreenAwake(isDriving);

  const stage: Stage = driveRoute ? 'navigate' : tour ? 'preview' : view;
  // At a stop there is something to decide, and while picking a point the buttons are needed.
  const canCompact = driveRoute ? isDriving : stage !== 'saved' && !isPicking;
  const isCompact = canCompact && (compactStages[stage] ?? stage === 'navigate');
  const drive = (route: RoutePlan, isSimulated = false) => {
    setTour(undefined);
    setSelection(undefined);
    setView('plan');
    setUnfinishedTrip(undefined);
    if (isSimulated) navigation.simulate(route);
    else navigation.start(route);
  };
  const selectStage = (target: Stage) => {
    if (target === 'navigate') {
      if (route) drive(route);
      return;
    }
    setSelection(undefined);
    setTour(target === 'preview' && route ? new TripTour(route) : undefined);
    setView(target === 'saved' ? 'saved' : 'plan');
  };

  /** Ends whatever is on screen and starts over from the same place. */
  const newTrip = () => {
    navigation.end();
    planner.clear();
    assistant.reset();
    setSelection(undefined);
    setTour(undefined);
    setView('plan');
  };

  /** Returns to planning with the current position and the stops that are still ahead. */
  const changeTrip = () => {
    const current = navigation.getState();
    if (!current) return;
    const { fix } = current;
    if (fix) {
      start.choose(
        current.isSimulated
          ? { source: 'manual', location: fix.location }
          : { source: 'device', ...fix },
      );
    }
    const ahead = current.status === 'visiting' ? current.stopIndex + 1 : current.stopIndex;
    planner.replaceStops(current.route.stops.slice(ahead));
    // The trip has already left, so only the arrival time still matters.
    planner.setTiming({ arriveBy: current.arriveBy });
    navigation.end();
  };

  const mapStops = useMemo(
    () =>
      driveRoute
        ? driveRoute.stops.slice(stopIndex).map(({ place, category }, offset) => {
            const index = passedStops + stopIndex + offset;
            return { id: `${index}`, index, category, name: place.name, location: place.location };
          })
        : stops.map(({ id, place, category }, index) => {
            const arriveAt = route?.legs[index]?.arriveAt;
            return {
              id,
              index,
              category,
              name: place.name,
              location: place.location,
              time: arriveAt && formatTime(arriveAt),
            };
          }),
    [driveRoute, stopIndex, passedStops, stops, route],
  );

  const selectedStop =
    selection?.type === 'stop' ? stops.find(({ id }) => id === selection.id) : undefined;
  const closeCard = () => {
    setSelection(undefined);
  };
  const addAndShow = (place: Place, category: StopCategory = 'other') => {
    planner.editStops({ type: 'added', place, category });
    setFocus({ location: place.location });
  };
  const addFromMap = (place: Place) => {
    planner.editStops({ type: 'added', place, category: 'other' });
    setView('plan');
    closeCard();
  };
  const startAtPlace = (place: Place) => {
    start.choose({ source: 'place', location: place.location, place });
  };
  const startAt = (point: Parameters<typeof start.choose>[0]) => {
    start.choose(point);
    setView('plan');
    closeCard();
  };

  // Only an exact address may be remembered as a place.
  const here =
    start.point?.source === 'place'
      ? start.point.place
      : address?.isExact
        ? address.place
        : undefined;
  const hasHome = savedPlaces.some(({ label }) => label.toLowerCase() === 'home');

  const sources = [
    ...stops.map((stop) => stop.place.source),
    start.point?.source === 'place' ? start.point.place.source : address?.place.source,
  ];

  const sessionNotice = session.isError && (
    <div role="alert" className="border-alert space-y-3 border-l-4 pl-3 text-sm">
      <p>
        The trip service is not responding. You can still set your start point while it reconnects.
      </p>
      <Button
        variant="secondary"
        disabled={session.isFetching}
        onClick={() => void session.refetch()}
      >
        Try again
      </Button>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh flex-col">
        <AppHeader
          stage={stage}
          hasRoute={route !== undefined && !isReviewing}
          onSelect={selectStage}
        />
        <div className="relative flex min-h-0 flex-1 flex-col-reverse md:block">
          {/* On wide screens the gap below the panel keeps the map provider's logo visible. */}
          <main
            className={`bg-surface shadow-panel z-10 flex max-h-[62%] flex-col md:absolute md:bottom-10 md:left-4 md:w-[26rem] md:rounded-3xl ${
              stage === 'plan' || stage === 'saved'
                ? 'md:top-4 md:max-h-none'
                : 'md:max-h-[calc(100%-3.5rem)]'
            }`}
          >
            {canCompact && (
              <PanelToggle
                isCompact={isCompact}
                onToggle={() => {
                  setCompactStages({ ...compactStages, [stage]: !isCompact });
                }}
              />
            )}
            {driveRoute ? (
              <NavigationPanel
                session={navigation}
                isCompact={isCompact}
                onChangeTrip={changeTrip}
                onNewTrip={newTrip}
              />
            ) : tour ? (
              <PreviewPanel
                tour={tour}
                isCompact={isCompact}
                onStart={() => {
                  drive(tour.route);
                }}
                onSimulate={() => {
                  drive(tour.route, true);
                }}
                onClose={() => {
                  selectStage('plan');
                }}
                onNewTrip={newTrip}
              />
            ) : (
              <>
                <div
                  className={`min-h-0 flex-1 space-y-6 overflow-y-auto p-5 ${isCompact ? 'max-md:hidden' : ''}`}
                >
                  {view === 'saved' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xl font-bold tracking-tight">Saved</h2>
                        <Button
                          variant="quiet"
                          aria-label="Back to the trip"
                          className="-my-1 -mr-2 size-11 rounded-full! px-0!"
                          onClick={() => {
                            selectStage('plan');
                          }}
                        >
                          <X aria-hidden size={20} />
                        </Button>
                      </div>
                      {sessionNotice}
                      {opening.error && <ErrorNotice error={opening.error} />}
                      <SavedPlacesPanel
                        hasSession={session.isSuccess}
                        getNear={getNear}
                        here={here}
                      />
                      <NotesPanel hasSession={session.isSuccess} />
                      <SavedTripsPanel
                        hasSession={session.isSuccess}
                        isOpening={opening.isPending}
                        onOpen={opening.mutate}
                      />
                      <YourData hasSession={session.isSuccess} />
                      {savedPlaces.some(({ place }) => place?.source === 'google') && (
                        <GoogleAttribution />
                      )}
                    </>
                  ) : (
                    <>
                      {unfinishedTrip && !isPicking && (
                        <ResumeTrip
                          trip={unfinishedTrip}
                          hasSession={session.isSuccess}
                          onResume={(resumed, from) => {
                            const point = { source: 'device' as const, ...from };
                            start.choose(point);
                            planner.adoptRoute(point, resumed);
                            navigation.resume(resumed, unfinishedTrip);
                            setUnfinishedTrip(undefined);
                          }}
                          onDiscard={() => {
                            forgetActiveTrip();
                            setUnfinishedTrip(undefined);
                          }}
                        />
                      )}
                      {!isPicking && (
                        <AssistantPanel
                          assistant={assistant}
                          hasStart={start.point !== undefined}
                          people={people}
                          stopCount={stops.length}
                          route={route}
                          onAccept={acceptProposal}
                          onRevise={reviseTrip}
                          onChooseTime={(timing) => {
                            changeSettings({ ...assistant.settings, timing });
                          }}
                          onAddPlace={(place) => {
                            addAndShow(place);
                          }}
                        />
                      )}
                      {sessionNotice}
                      {sources.includes('fake') && (
                        <p className="bg-mist rounded-xl p-3 text-sm">
                          Sample data: these places are invented and travel times are estimates.
                        </p>
                      )}
                      {!isPicking && (
                        <section aria-label="Trip options" className="space-y-3">
                          <TripOptions
                            settings={assistant.settings}
                            // A reply on its way was asked for with the settings shown.
                            isDisabled={assistant.isPending && !assistant.isChanging}
                            onChange={changeSettings}
                          />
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
                      {planner.restore && (
                        <p
                          role="status"
                          className="bg-mist flex items-center justify-between gap-2 rounded-xl py-1 pr-1 pl-3 text-sm"
                        >
                          Trip cleared.
                          <Button variant="quiet" onClick={planner.restore}>
                            <Undo2 aria-hidden size={16} />
                            Undo
                          </Button>
                        </p>
                      )}
                      <section
                        aria-label="Trip timeline"
                        className={isPicking ? undefined : 'border-line border-t pt-5'}
                      >
                        {stops.length > 0 && !isPicking && (
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <h2 className="text-lg font-bold tracking-tight">Trip timeline</h2>
                            <Button variant="quiet" className="-my-2 -mr-3" onClick={newTrip}>
                              <RotateCcw aria-hidden size={16} />
                              New trip
                            </Button>
                          </div>
                        )}
                        <StartRow
                          avatar={people.traveller.avatar}
                          point={start.point}
                          address={address}
                          route={route}
                          onSaveHome={
                            // The assistant may be offering the same thing.
                            here &&
                            session.isSuccess &&
                            !hasHome &&
                            !savingHome.isPending &&
                            assistant.reply?.type !== 'savePlace'
                              ? () => {
                                  savingHome.mutate({ label: 'Home', placeId: here.placeId });
                                }
                              : undefined
                          }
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
                              places={
                                <>
                                  <SavedPlaceChips
                                    places={savedPlaces}
                                    action="Start at"
                                    onSelect={startAtPlace}
                                  />
                                  <PlaceSearch
                                    label="Or search for a start"
                                    selectLabel="Start at"
                                    getNear={getNear}
                                    onSelect={startAtPlace}
                                  />
                                </>
                              }
                            />
                          }
                        />
                        <StopList
                          stops={stops}
                          route={route}
                          dispatch={planner.editStops}
                          activeStopId={pointedStopId ?? selectedStop?.id}
                          onPoint={setPointedStopId}
                          onSelect={({ id, place }) => {
                            setFocus({ location: place.location });
                            selectStop(id);
                          }}
                        />
                      </section>
                      {!isPicking && (
                        <section
                          aria-label="Add places"
                          className="border-line space-y-3 border-t pt-5"
                        >
                          {stops.length < MAX_PLACES ? (
                            <>
                              <PlaceSearch
                                label={
                                  stops.length === 0 ? 'Where are you going?' : 'Add another place'
                                }
                                selectLabel="Add"
                                getNear={getNear}
                                showCategories
                                onSelect={addAndShow}
                              />
                              <SavedPlaceChips
                                places={savedPlaces}
                                action="Go to"
                                onSelect={(place) => {
                                  addAndShow(place);
                                }}
                              />
                            </>
                          ) : (
                            <p className="text-sm">
                              This trip has the most places allowed ({MAX_PLACES}).
                            </p>
                          )}
                        </section>
                      )}
                      {route && request && !isPicking && !isReviewing && (
                        <section aria-label="Keep this trip" className="border-line border-t pt-5">
                          <SaveTripForm key={JSON.stringify(request)} request={request} />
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
                        <OutdatedTimes
                          route={route}
                          isUpdating={planner.isPlanning}
                          onUpdate={() => {
                            // A failure is held by the planner and shown above.
                            planner.planRoute(request).catch(() => undefined);
                          }}
                        />
                        {route.deadline && <DeadlineStatus {...route.deadline} />}
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            onClick={() => {
                              drive(route);
                            }}
                          >
                            Start navigation
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => {
                              selectStage('preview');
                            }}
                          >
                            Preview trip
                          </Button>
                        </div>
                      </>
                    )}
                  </footer>
                )}
              </>
            )}
          </main>

          <section aria-label="Map" className="relative min-h-0 flex-1 md:absolute md:inset-0">
            <MapSurface
              initialCenter={INITIAL_CENTER}
              start={driveRoute ? undefined : start.point?.location}
              stops={mapStops}
              route={driveRoute ?? route}
              vehicle={driveRoute ? navigation.vehicle : tour}
              avatar={people.traveller.avatar}
              isPicking={isPicking}
              activeStopId={pointedStopId ?? selectedStop?.id}
              focus={focus}
              onStopPoint={setPointedStopId}
              onStopSelect={selectStop}
              onTap={setSelection}
              hasGoogleContent={sources.includes('google')}
              onCenterChange={trackCenter}
            />
            <MapOverlay session={navigation} />
            {selection && !driveRoute && !tour && (
              <div className="pointer-events-none absolute inset-x-3 bottom-7 z-10 flex justify-center md:left-[28.5rem]">
                {selection.type === 'stop' ? (
                  selectedStop && (
                    <StopCard
                      key={selectedStop.id}
                      stop={selectedStop}
                      index={stops.indexOf(selectedStop)}
                      arriveAt={route?.legs[stops.indexOf(selectedStop)]?.arriveAt}
                      onRemove={() => {
                        planner.editStops({ type: 'removed', id: selectedStop.id });
                        closeCard();
                      }}
                      onClose={closeCard}
                    />
                  )
                ) : (
                  <MapCard
                    key={JSON.stringify(selection)}
                    selection={selection}
                    isTripFull={stops.length >= MAX_PLACES}
                    onAdd={addFromMap}
                    onStartAtPlace={(place) => {
                      startAt({ source: 'place', location: place.location, place });
                    }}
                    onStartAtPoint={(location) => {
                      startAt({ source: 'manual', location });
                    }}
                    onClose={closeCard}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </MotionConfig>
  );
}
