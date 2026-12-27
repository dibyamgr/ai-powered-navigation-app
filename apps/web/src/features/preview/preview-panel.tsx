import { Clock, FlaskConical, Navigation, Pause, Play, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useEffect, useSyncExternalStore } from 'react';

import { Button } from '../../components/button';
import { formatClock, formatDistance, formatDuration, formatTime } from '../../lib/format';
import { GoogleAttribution } from '../places/place-facts';
import { DeadlineStatus } from '../trip/deadline-notice';
import { DepartureNotice } from '../trip/route-summary';
import { StopNumber } from '../trip/stop-number';
import { TRAVEL_MODES } from '../trip/travel-modes';
import type { TripTour } from './trip-tour';

/** The slider needs far fewer redraws than the map, which follows every frame by itself. */
const STEPS_PER_SECOND = 5;

interface PreviewPanelProps {
  tour: TripTour;
  /** On phones, leaves only the playback controls. */
  isCompact: boolean;
  onStart: () => void;
  onSimulate: () => void;
  onClose: () => void;
  onNewTrip: () => void;
}

export function PreviewPanel({
  tour,
  isCompact,
  onStart,
  onSimulate,
  onClose,
  onNewTrip,
}: PreviewPanelProps) {
  const isMotionReduced = useReducedMotion() ?? false;
  const elapsed = useSyncExternalStore(
    tour.subscribe,
    () => Math.round(tour.elapsed * STEPS_PER_SECOND) / STEPS_PER_SECOND,
  );
  const isPlaying = useSyncExternalStore(tour.subscribe, () => tour.isPlaying);
  const stopIndex = useSyncExternalStore(tour.subscribe, () => tour.stopIndex);

  useEffect(() => {
    if (!isMotionReduced) tour.play();
    return () => {
      tour.pause();
    };
  }, [tour, isMotionReduced]);

  const { route } = tour;
  const arriveAt = route.legs.at(-1)?.arriveAt;
  const { length } = route.stops;
  return (
    <section aria-label="Trip preview" className="flex min-h-0 flex-1 flex-col">
      <div
        className={`min-h-0 flex-1 space-y-4 overflow-y-auto p-5 ${isCompact ? 'max-md:hidden' : ''}`}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight">Trip preview</h2>
            <Button
              variant="quiet"
              aria-label="Close preview"
              className="-my-1 -mr-2 size-11 rounded-full! px-0!"
              onClick={onClose}
            >
              <X aria-hidden size={20} />
            </Button>
          </div>
          <p className="mt-1 flex gap-2 text-sm font-semibold tabular-nums">
            <span className="bg-mint text-route-deep rounded-full px-3 py-1">
              {formatDuration(route.totalSeconds)}
            </span>
            {arriveAt && (
              <span className="bg-mint text-route-deep rounded-full px-3 py-1">
                Arrive {formatTime(arriveAt)}
              </span>
            )}
          </p>
        </div>
        <p className="text-ink-soft text-sm">
          {length === 1 ? '1 stop' : `${length} stops`}, {formatDistance(route.distanceMeters)}
        </p>
        <DepartureNotice route={route} />
        {route.deadline && <DeadlineStatus {...route.deadline} />}

        <ol aria-label="Stops" className="space-y-1">
          <li className="flex items-center gap-3 px-2 py-1.5">
            <Clock aria-hidden size={18} className="text-route mx-[0.4375rem] shrink-0" />
            <span className="flex-1 font-semibold">Start</span>
            <span className="text-sm tabular-nums">{formatTime(route.departAt)}</span>
          </li>
          {route.stops.map(({ place }, index) => (
            <li
              key={`${index}-${place.placeId}`}
              className={`flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors ${
                index === stopIndex ? 'bg-mint' : ''
              }`}
            >
              <StopNumber index={index} />
              <span className="min-w-0 flex-1 truncate font-semibold">{place.name}</span>
              <span className="text-sm tabular-nums">
                {formatTime(route.legs[index]?.arriveAt ?? route.departAt)}
              </span>
            </li>
          ))}
        </ol>
        {route.source === 'google' && <GoogleAttribution />}
      </div>

      <footer className="border-line shrink-0 space-y-3 border-t p-5">
        <div className="flex items-center gap-3">
          <Button
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            className="size-11 rounded-full! px-0!"
            onClick={() => {
              if (isPlaying) tour.pause();
              else tour.play();
            }}
          >
            {isPlaying ? <Pause aria-hidden size={18} /> : <Play aria-hidden size={18} />}
          </Button>
          <input
            type="range"
            aria-label="Preview position"
            aria-valuetext={`${formatClock(elapsed)} of ${formatClock(tour.seconds)}`}
            min={0}
            max={tour.seconds}
            step={1 / STEPS_PER_SECOND}
            value={elapsed}
            onChange={(event) => {
              tour.seek(event.target.valueAsNumber);
            }}
            className="accent-route h-6 min-w-0 flex-1 cursor-pointer"
          />
          <span className="text-ink-soft text-sm tabular-nums">
            {formatClock(elapsed)} / {formatClock(tour.seconds)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={onStart}>
            <Navigation aria-hidden size={16} className="hidden sm:block" />
            Start navigation
          </Button>
          <Button variant="secondary" onClick={onNewTrip}>
            New trip
          </Button>
        </div>
        <div className="text-ink-soft flex items-center justify-between gap-2 text-sm">
          <p>See live navigation without moving.</p>
          <Button variant="quiet" className="-mr-3 shrink-0 px-3!" onClick={onSimulate}>
            <FlaskConical aria-hidden size={16} />
            {TRAVEL_MODES[route.mode].simulate}
          </Button>
        </div>
      </footer>
    </section>
  );
}
