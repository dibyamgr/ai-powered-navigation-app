import { AlarmClock } from 'lucide-react';

import type { RoutePlan } from '@app/contracts';

import { Button } from '../../components/button';
import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import { useNow } from '../../lib/use-now';
import { formatDeadline, isOutdated } from './deadline';
import { actualMode, TRAVEL_MODES } from './travel-modes';

export function RouteSummary({ route }: { route: RoutePlan }) {
  const arriveAt = route.legs.at(-1)?.arriveAt;
  const visitSeconds = route.totalSeconds - route.travelSeconds;
  return (
    <div role="status" className="tabular-nums">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-2xl font-bold tracking-tight">{formatDuration(route.totalSeconds)}</p>
        {arriveAt && <p className="font-bold">Arrive {formatTime(arriveAt)}</p>}
      </div>
      <p className="text-ink-soft text-sm">
        {formatDistance(route.distanceMeters)}, {formatDuration(route.travelSeconds)}{' '}
        {TRAVEL_MODES[actualMode(route.mode, route.legs)].travelling}
        {visitSeconds > 0 && `, ${formatDuration(visitSeconds)} at stops`}
        {route.departure === 'now' && '. Leaving now'}.
      </p>
      <DepartureNotice route={route} />
    </div>
  );
}

/** The time to leave, unless that is now. */
export const DepartureNotice = ({ route: { departure, departAt } }: { route: RoutePlan }) =>
  departure !== 'now' && (
    <p className="bg-mint text-route-deep mt-2 flex items-center gap-2 rounded-xl px-3 py-2 font-bold">
      <AlarmClock aria-hidden size={18} className="shrink-0" />
      Leave at {formatDeadline(departAt)}
    </p>
  );

interface OutdatedTimesProps {
  route: RoutePlan;
  isUpdating: boolean;
  onUpdate: () => void;
}

/** Appears when the trip stays on screen until its departure has passed. */
export function OutdatedTimes({ route, isUpdating, onUpdate }: OutdatedTimesProps) {
  const now = useNow();
  if (!isOutdated(route, now)) return null;
  return (
    <div className="border-alert flex items-center justify-between gap-3 border-l-4 pl-3 text-sm">
      <p>These times are for leaving at {formatTime(route.departAt)}, which has passed.</p>
      <Button variant="secondary" className="shrink-0" disabled={isUpdating} onClick={onUpdate}>
        Update times
      </Button>
    </div>
  );
}
