import { ArrowDown, ArrowUp, X } from 'lucide-react';
import type { ReactNode } from 'react';

import type { RoutePlan } from '@app/contracts';

import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import type { DraftStop, DraftStopsAction } from './draft-stops';

const MAX_VISIT_MINUTES = 480;

interface StopListProps {
  stops: DraftStop[];
  /** Present only while it matches the listed stops. */
  route: RoutePlan | undefined;
  dispatch: (action: DraftStopsAction) => void;
}

export function StopList({ stops, route, dispatch }: StopListProps) {
  return (
    <ol aria-label="Stops" className="space-y-3">
      {stops.map((stop, index) => {
        const isDestination = index === stops.length - 1;
        const leg = route?.legs[index];
        const { name } = stop.place;
        return (
          <li key={stop.id} className="border-line border-t pt-3">
            {leg && (
              <p className="text-ink-soft mb-2 text-sm tabular-nums">
                {formatDuration(leg.travelSeconds)} drive, {formatDistance(leg.distanceMeters)}.
                Arrive {formatTime(leg.arriveAt)}
              </p>
            )}
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className="bg-signal text-paper mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold"
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">{name}</p>
                {isDestination ? (
                  <p>Destination</p>
                ) : (
                  <label className="mt-1 flex items-center gap-2 whitespace-nowrap">
                    Stay for
                    <input
                      type="number"
                      min={0}
                      max={MAX_VISIT_MINUTES}
                      aria-label={`Minutes at ${name}`}
                      value={stop.durationMinutes}
                      onChange={(event) => {
                        const minutes = Math.round(event.target.valueAsNumber || 0);
                        dispatch({
                          type: 'durationChanged',
                          id: stop.id,
                          minutes: Math.min(MAX_VISIT_MINUTES, Math.max(0, minutes)),
                        });
                      }}
                      className="border-ink/40 min-h-11 w-20 rounded-md border bg-white px-2"
                    />
                    min
                  </label>
                )}
              </div>
              <div className="flex">
                <IconButton
                  label={`Move ${name} earlier`}
                  disabled={index === 0}
                  onClick={() => {
                    dispatch({ type: 'moved', id: stop.id, by: -1 });
                  }}
                >
                  <ArrowUp aria-hidden size={18} />
                </IconButton>
                <IconButton
                  label={`Move ${name} later`}
                  disabled={isDestination}
                  onClick={() => {
                    dispatch({ type: 'moved', id: stop.id, by: 1 });
                  }}
                >
                  <ArrowDown aria-hidden size={18} />
                </IconButton>
                <IconButton
                  label={`Remove ${name}`}
                  onClick={() => {
                    dispatch({ type: 'removed', id: stop.id });
                  }}
                >
                  <X aria-hidden size={18} />
                </IconButton>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

interface IconButtonProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

const IconButton = ({ label, children, ...props }: IconButtonProps) => (
  <button
    type="button"
    aria-label={label}
    className="hover:bg-shoal grid size-11 place-items-center rounded-md disabled:opacity-30"
    {...props}
  >
    {children}
  </button>
);
