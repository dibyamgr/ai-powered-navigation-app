import {
  Bus,
  Footprints,
  CornerUpLeft,
  CornerUpRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  FlaskConical,
  MapPin,
  Merge,
  RotateCw,
  Undo2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { Maneuver } from '@app/contracts';

import { Button } from '../../components/button';
import { formatDistance, formatTime } from '../../lib/format';
import type { NavigationSession } from './navigation-session';
import { estimate } from './navigation-state';
import type { TransitStep } from './navigation-state';
import { useNavigationState } from './use-navigation';

const DIRECTION_ICONS: Record<Maneuver['direction'], LucideIcon> = {
  left: CornerUpLeft,
  right: CornerUpRight,
  slightLeft: ArrowUpLeft,
  slightRight: ArrowUpRight,
  uTurn: Undo2,
  roundabout: RotateCw,
  merge: Merge,
  straight: ArrowUp,
};

/** Shown over the map while driving: the next instruction, and controls for a simulated drive. */
export function MapOverlay({ session }: { session: NavigationSession }) {
  const state = useNavigationState(session, (current) => current);
  if (state?.status !== 'driving') return null;
  const { nextManeuver, transitStep, metersToStop, stops } = estimate(state);
  const stopName = stops[0]?.stop.place.name ?? 'your stop';
  // Instructions of the old route would mislead a driver who has left it.
  const isOffRoute = state.offRouteFixes > 0;
  const Icon = transitStep
    ? transitStep.kind === 'ride'
      ? Bus
      : Footprints
    : nextManeuver
      ? DIRECTION_ICONS[nextManeuver.direction]
      : MapPin;
  const instruction = transitStep
    ? describeStep(transitStep, stopName)
    : (nextManeuver?.text ?? `Arrive at ${stopName}`);

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col items-start gap-2 md:right-4 md:left-[28.5rem] md:gap-3">
      {/* On phones the map shows through. Below 75% the white text would lack contrast. */}
      <div className="bg-route-deep/75 md:bg-route-deep shadow-panel flex w-full max-w-lg items-center gap-4 rounded-2xl px-4 py-3 text-white md:px-5 md:py-4">
        {isOffRoute ? (
          <p className="text-lg font-bold">Checking your position…</p>
        ) : (
          <>
            <Icon aria-hidden className="size-8 shrink-0 md:size-10" strokeWidth={2.5} />
            <p className="line-clamp-2 min-w-0 flex-1 text-lg leading-tight font-bold md:text-2xl">
              {instruction}
            </p>
            {!transitStep && (
              <p className="shrink-0 text-lg font-semibold tabular-nums md:text-xl">
                {formatDistance(nextManeuver?.metersAway ?? metersToStop)}
              </p>
            )}
          </>
        )}
      </div>
      {state.isSimulated && (
        <section
          aria-label="Demo controls"
          className="shadow-panel pointer-events-auto flex items-center gap-2 rounded-2xl bg-white py-1 pr-1 pl-3 text-sm"
        >
          <FlaskConical aria-hidden size={16} className="shrink-0" />
          <p className="leading-tight">Simulated trip, faster than real time</p>
          <Button
            variant="secondary"
            onClick={() => {
              session.takeWrongTurn();
            }}
          >
            Take a wrong turn
          </Button>
        </section>
      )}
    </div>
  );
}

function describeStep({ kind, ride }: TransitStep, stopName: string): string {
  if (!ride) return `Walk to ${stopName}`;
  if (kind === 'ride') return `Ride bus ${ride.line} to ${ride.to}`;
  return `Walk to ${ride.from} for bus ${ride.line} at ${formatTime(ride.departAt)}`;
}
