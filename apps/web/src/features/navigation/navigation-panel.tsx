import { Check } from 'lucide-react';

import { Button } from '../../components/button';
import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import { COMPANION_NAME } from '../companion/companion-message';
import { Confetti } from '../companion/confetti';
import { Puffin } from '../companion/puffin';
import { GoogleAttribution } from '../places/place-facts';
import { DeadlineStatus } from '../trip/deadline-notice';
import { StopNumber } from '../trip/stop-number';
import { TRAVEL_MODES } from '../trip/travel-modes';
import type { NavigationSession } from './navigation-session';
import { estimate } from './navigation-state';
import type { NavigationState, RerouteReason, StopEstimate } from './navigation-state';
import { useNavigationState } from './use-navigation';

const REROUTE_MESSAGES: Record<RerouteReason, string> = {
  offRoute: 'You left the route. Finding a new one…',
  departed: 'Finding the route to your next stop…',
  skipped: 'Stop skipped. Updating your route…',
  refresh: 'Updating arrival times…',
};

interface NavigationPanelProps {
  session: NavigationSession;
  /** On phones, leaves only what a driver needs at a glance. */
  isCompact: boolean;
  onChangeTrip: () => void;
  onNewTrip: () => void;
}

export function NavigationPanel({
  session,
  isCompact,
  onChangeTrip,
  onNewTrip,
}: NavigationPanelProps) {
  const state = useNavigationState(session, (current) => current);
  if (!state) return null;
  const { stops, legProgress, metersToStop, slackSeconds } = estimate(state);
  const [next, ...later] = stops;
  if (!next) return null;
  const { name, address } = next.stop.place;
  const hasArrived = state.status === 'arrived';
  const hideCompact = isCompact ? 'max-md:hidden' : '';
  const hasNews = Boolean(state.pending ?? state.failedReason) || state.isSignalWeak || !state.fix;

  return (
    <section aria-label="Navigation" className="relative flex min-h-0 flex-1 flex-col">
      {hasArrived && <Confetti />}
      <div
        className={`min-h-0 flex-1 space-y-5 overflow-y-auto p-5 ${isCompact ? 'max-md:space-y-3 max-md:py-3' : ''}`}
      >
        <div className={`flex items-start gap-3 ${isCompact ? 'max-md:items-center' : ''}`}>
          <div className={isCompact ? 'md:pt-1' : 'pt-1'}>
            <StopNumber index={next.tripIndex} />
          </div>
          <div className="min-w-0">
            <p className={`text-ink-soft text-sm font-semibold ${hideCompact}`}>{heading(state)}</p>
            <h2
              className={`text-2xl leading-tight font-bold tracking-tight ${isCompact ? 'max-md:truncate max-md:text-lg' : ''}`}
            >
              {name}
            </h2>
            <p className={`text-ink-soft truncate text-sm ${hideCompact}`}>{address}</p>
          </div>
        </div>

        {state.status === 'driving' && (
          <div>
            <div className="flex items-end justify-between gap-3 tabular-nums">
              <div>
                <p
                  className={`text-4xl font-bold tracking-tight ${isCompact ? 'max-md:text-3xl' : ''}`}
                >
                  {formatDuration(next.secondsAway)}
                </p>
                <p className="text-ink-soft text-sm">{formatDistance(metersToStop)} to go</p>
              </div>
              <div className="border-line border-l pl-5">
                <p className="text-ink-soft text-sm">Arrive</p>
                <p className="text-xl font-bold">{formatTime(next.arriveAt)}</p>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label={`Progress to ${name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(legProgress * 100)}
              className="bg-line mt-3 h-2 overflow-hidden rounded-full"
            >
              <div
                className="bg-route-bright h-full origin-left rounded-full transition-transform duration-500 ease-linear"
                style={{ transform: `scaleX(${legProgress})` }}
              />
            </div>
          </div>
        )}

        {/* Stays in the page when compact, so that screen readers announce changes. */}
        <div
          className={`bg-ai-soft flex gap-3 rounded-2xl p-4 ${
            isCompact ? (hasNews ? 'max-md:py-2' : 'max-md:sr-only') : ''
          }`}
        >
          <Puffin
            mood={hasArrived ? 'happy' : state.pending ? 'thinking' : 'idle'}
            className={`-my-1 h-14 w-13 shrink-0 ${hideCompact}`}
          />
          <div className="min-w-0">
            <p className="text-ai text-sm font-bold">{COMPANION_NAME}, your guide</p>
            <p role="status">{statusMessage(state)}</p>
          </div>
        </div>
        {next.tripIndex + later.length > 0 && (
          <div className={hideCompact}>
            <TripProgress next={next} later={later} hasArrived={hasArrived} />
          </div>
        )}

        {state.arriveBy && slackSeconds !== undefined && !hasArrived && (
          <DeadlineStatus slackSeconds={slackSeconds} at={state.arriveBy} />
        )}

        {state.isDenied && (
          <p role="alert" className="border-alert border-l-4 pl-3 text-sm">
            Location access is off, so your position cannot be followed. Allow it in your browser
            settings, then start again.
          </p>
        )}
        {state.route.source === 'google' && <GoogleAttribution />}
      </div>

      <footer className={`border-line flex shrink-0 flex-wrap gap-2 border-t p-4 ${hideCompact}`}>
        {state.status === 'visiting' && (
          <Button
            className="w-full"
            onClick={() => {
              session.continueTrip();
            }}
          >
            Continue to next stop
          </Button>
        )}
        {state.status === 'driving' && later.length > 0 && (
          <Button
            variant="secondary"
            className="px-3! sm:px-4!"
            onClick={() => {
              session.skipStop();
            }}
          >
            Skip this stop
          </Button>
        )}
        {hasArrived ? (
          <Button className="flex-1" onClick={onNewTrip}>
            Plan a new trip
          </Button>
        ) : (
          <Button variant="secondary" className="px-3! sm:px-4!" onClick={onChangeTrip}>
            Change trip
          </Button>
        )}
        <Button
          variant={hasArrived ? 'secondary' : 'quiet'}
          className="px-3! sm:px-4!"
          onClick={() => {
            session.end();
          }}
        >
          {hasArrived ? 'Back to this trip' : 'End trip'}
        </Button>
      </footer>
    </section>
  );
}

function heading({ status, route }: NavigationState): string {
  if (status === 'driving') return TRAVEL_MODES[route.mode].headingTo;
  return status === 'visiting' ? 'You are at' : 'You have arrived at';
}

function statusMessage(state: NavigationState): string {
  if (state.pending) return REROUTE_MESSAGES[state.pending.reason];
  if (state.failedReason) return 'No new route yet. Trying again shortly.';
  if (state.status === 'arrived') return 'We made it! That was the last stop.';
  if (state.status === 'visiting') return 'Take your time. I’ll be ready when you are.';
  if (state.isSignalWeak) return 'Weak location signal.';
  return state.fix
    ? 'We’re on route. I’ll tell you if anything changes.'
    : 'Waiting for your location…';
}

interface TripProgressProps {
  next: StopEstimate;
  later: StopEstimate[];
  hasArrived: boolean;
}

/** Stops behind the driver are shown as done; a recalculated route no longer names them. */
function TripProgress({ next, later, hasArrived }: TripProgressProps) {
  const doneCount = next.tripIndex + (hasArrived ? 1 : 0);
  const ahead = hasArrived ? [] : [next, ...later];
  return (
    <div role="group" aria-label="Trip progress" tabIndex={0} className="-mx-1 overflow-x-auto p-1">
      <ol className="flex">
        {Array.from({ length: doneCount }, (_, index) => (
          <ProgressStep key={index} isFirst={index === 0} isReached label="Done">
            <span className="bg-route grid size-8 place-items-center rounded-full text-white">
              <Check aria-hidden size={18} strokeWidth={3} />
            </span>
          </ProgressStep>
        ))}
        {ahead.map(({ tripIndex, stop, arriveAt }) => (
          <ProgressStep
            key={tripIndex}
            isFirst={tripIndex === 0}
            isReached={tripIndex === next.tripIndex}
            label={stop.place.name}
            detail={formatTime(arriveAt)}
          >
            {tripIndex === next.tripIndex ? (
              <StopNumber index={tripIndex} />
            ) : (
              <span
                aria-hidden
                className="border-line grid size-8 place-items-center rounded-full border-2 bg-white font-bold"
              >
                {tripIndex + 1}
              </span>
            )}
          </ProgressStep>
        ))}
      </ol>
    </div>
  );
}

interface ProgressStepProps {
  isFirst: boolean;
  isReached: boolean;
  label: string;
  detail?: string;
  children: React.ReactNode;
}

const ProgressStep = ({ isFirst, isReached, label, detail, children }: ProgressStepProps) => (
  <li className="relative flex min-w-24 flex-1 flex-col items-center px-1 text-center text-sm">
    {!isFirst && (
      <span
        aria-hidden
        className={`absolute top-3.5 right-1/2 h-1 w-full ${isReached ? 'bg-route-bright' : 'bg-line'}`}
      />
    )}
    <span className="relative z-10">{children}</span>
    <span className="mt-1.5 line-clamp-2 leading-tight font-semibold">{label}</span>
    {detail && <span className="text-ink-soft tabular-nums">{detail}</span>}
  </li>
);
