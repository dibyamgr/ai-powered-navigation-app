import { TriangleAlert } from 'lucide-react';

import { Button } from '../../components/button';
import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import { GoogleAttribution } from '../places/place-search';
import { DeadlineStatus } from '../trip/deadline-notice';
import { stopColor } from '../trip/stop-colors';
import { estimate } from './navigation-state';
import type { NavigationState, RerouteReason, StopEstimate } from './navigation-state';
import type { NavigationSession } from './navigation-session';
import { useNavigationState } from './use-navigation';

const REROUTE_MESSAGES: Record<RerouteReason, string> = {
  offRoute: 'You left the route. Finding a new one…',
  departed: 'Finding the route to your next stop…',
  skipped: 'Stop skipped. Updating your route…',
  refresh: 'Updating arrival times…',
};

interface NavigationPanelProps {
  session: NavigationSession;
  onChangeTrip: () => void;
}

export function NavigationPanel({ session, onChangeTrip }: NavigationPanelProps) {
  const state = useNavigationState(session, (current) => current);
  if (!state) return null;
  const { stops, legProgress, metersToStop, slackSeconds } = estimate(state);
  const [next, ...later] = stops;
  if (!next) return null;
  const { name, address } = next.stop.place;

  return (
    <section aria-label="Navigation" className="flex min-h-0 flex-1 flex-col">
      {state.isSimulated && (
        <p className="bg-ink flex shrink-0 items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white md:rounded-t-2xl">
          <TriangleAlert aria-hidden size={16} />
          Simulated drive, faster than real time
        </p>
      )}

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <div>
          <p className="text-ink-soft font-semibold">{HEADINGS[state.status]}</p>
          <div className="mt-1 flex items-start gap-3">
            <StopNumber index={next.tripIndex} />
            <div className="min-w-0">
              <h2 className="text-2xl leading-tight font-extrabold tracking-tight">{name}</h2>
              <p className="text-ink-soft truncate text-sm">{address}</p>
            </div>
          </div>
        </div>

        {state.status === 'driving' && (
          <div>
            <div className="flex items-baseline justify-between gap-3 tabular-nums">
              <p className="text-4xl font-extrabold tracking-tight">
                {formatDuration(next.secondsAway)}
              </p>
              <p className="text-lg font-bold">Arrive {formatTime(next.arriveAt)}</p>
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
                className="bg-route h-full origin-left transition-transform duration-500 ease-linear"
                style={{ transform: `scaleX(${legProgress})` }}
              />
            </div>
            <p className="text-ink-soft mt-1.5 text-sm tabular-nums">
              {formatDistance(metersToStop)} to go
            </p>
          </div>
        )}

        <p role="status" className="text-route-deep font-semibold empty:hidden">
          {statusMessage(state)}
        </p>
        {state.isDenied && (
          <p role="alert" className="border-alert border-l-4 pl-3 text-sm">
            Location access is off, so your position cannot be followed. Allow it in your browser
            settings, then start again.
          </p>
        )}

        {state.arriveBy && slackSeconds !== undefined && state.status !== 'arrived' && (
          <DeadlineStatus slackSeconds={slackSeconds} at={state.arriveBy} />
        )}
        {later.length > 0 && <LaterStops stops={later} />}
        {state.route.source === 'google' && <GoogleAttribution />}
      </div>

      <footer className="border-line flex shrink-0 flex-wrap gap-2 border-t p-5">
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
            onClick={() => {
              session.skipStop();
            }}
          >
            Skip this stop
          </Button>
        )}
        {state.status === 'driving' && state.isSimulated && (
          <Button
            variant="secondary"
            onClick={() => {
              session.takeWrongTurn();
            }}
          >
            Take a wrong turn
          </Button>
        )}
        {state.status !== 'arrived' && (
          <Button variant="secondary" onClick={onChangeTrip}>
            Change trip
          </Button>
        )}
        <Button
          variant={state.status === 'arrived' ? 'primary' : 'quiet'}
          onClick={() => {
            session.end();
          }}
        >
          {state.status === 'arrived' ? 'Done' : 'End'}
        </Button>
      </footer>
    </section>
  );
}

const HEADINGS: Record<NavigationState['status'], string> = {
  driving: 'Driving to',
  visiting: 'You are at',
  arrived: 'You have arrived at',
};

function statusMessage(state: NavigationState): string {
  if (state.pending) return REROUTE_MESSAGES[state.pending.reason];
  if (state.failedReason) return 'No new route yet. Trying again shortly.';
  if (state.isSignalWeak) return 'Weak location signal.';
  return state.fix || state.status !== 'driving' ? '' : 'Waiting for your location…';
}

const StopNumber = ({ index }: { index: number }) => (
  <span
    aria-hidden
    className="grid size-8 shrink-0 place-items-center rounded-full pt-0.5 font-extrabold text-white"
    style={{ backgroundColor: stopColor(index) }}
  >
    {index + 1}
  </span>
);

const LaterStops = ({ stops }: { stops: StopEstimate[] }) => (
  <div className="border-line border-t pt-4">
    <h3 className="mb-3 font-bold">After that</h3>
    <ol className="space-y-3">
      {stops.map(({ tripIndex, stop, arriveAt }) => (
        <li key={tripIndex} className="flex items-center gap-3">
          <StopNumber index={tripIndex} />
          <span className="min-w-0 flex-1 truncate font-semibold">{stop.place.name}</span>
          <span className="font-bold tabular-nums">{formatTime(arriveAt)}</span>
        </li>
      ))}
    </ol>
  </div>
);
