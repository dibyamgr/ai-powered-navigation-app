import type { RoutePlan } from '@app/contracts';

import { formatDistance, formatDuration, formatTime } from '../../lib/format';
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
        {visitSeconds > 0 && `, ${formatDuration(visitSeconds)} at stops`}. Leaving now.
      </p>
    </div>
  );
}
