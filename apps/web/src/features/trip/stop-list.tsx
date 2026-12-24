import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import type { RoutePlan } from '@app/contracts';

import { CATEGORY_ICONS } from './category-icons';
import type { DraftStop, DraftStopsAction } from './draft-stops';
import { StopNumber } from './stop-number';
import { TimelineRow } from './timeline-row';

const MAX_VISIT_MINUTES = 480;

interface StopListProps {
  stops: DraftStop[];
  /** Present only while it matches the listed stops. */
  route: RoutePlan | undefined;
  dispatch: (action: DraftStopsAction) => void;
  /** Stop that is pointed at, here or on the map. */
  activeStopId: string | undefined;
  onPoint: (id: string | undefined) => void;
  onSelect: (stop: DraftStop) => void;
}

export function StopList({
  stops,
  route,
  dispatch,
  activeStopId,
  onPoint,
  onSelect,
}: StopListProps) {
  return (
    <ol aria-label="Stops">
      {stops.map((stop, index) => {
        const isDestination = index === stops.length - 1;
        const { name, address } = stop.place;
        const nextLeg = route?.legs[index + 1];
        return (
          <motion.li
            key={stop.id}
            layout="position"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            onPointerEnter={() => {
              onPoint(stop.id);
            }}
            onPointerLeave={() => {
              onPoint(undefined);
            }}
            className={`-mx-2 rounded-2xl px-2 transition-colors ${
              stop.id === activeStopId ? 'bg-mint/60' : ''
            }`}
          >
            <TimelineRow
              heading={name}
              icon={CATEGORY_ICONS[stop.category]}
              hasNext={!isDestination}
              time={route?.legs[index]?.arriveAt}
              nextLeg={route && nextLeg && { leg: nextLeg, index: index + 1, mode: route.mode }}
              marker={
                <button
                  type="button"
                  aria-label={`Show stop ${index + 1}, ${name}, on the map`}
                  className="rounded-full transition-transform hover:scale-115"
                  onClick={() => {
                    onSelect(stop);
                  }}
                >
                  <StopNumber index={index} />
                </button>
              }
            >
              <p className="text-ink-soft truncate text-sm" title={address}>
                {address}
              </p>
              <div className="mt-1 flex items-center justify-between gap-x-2">
                {isDestination ? (
                  <p className="text-sm font-semibold">Destination</p>
                ) : (
                  <VisitLength
                    name={name}
                    minutes={stop.durationMinutes}
                    onChange={(minutes) => {
                      dispatch({ type: 'durationChanged', id: stop.id, minutes });
                    }}
                  />
                )}
                <div className="-mr-2 flex">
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
            </TimelineRow>
          </motion.li>
        );
      })}
    </ol>
  );
}

interface VisitLengthProps {
  name: string;
  minutes: number;
  onChange: (minutes: number) => void;
}

const VisitLength = ({ name, minutes, onChange }: VisitLengthProps) => (
  <label className="flex items-center gap-2 text-sm whitespace-nowrap">
    Stay
    <input
      type="number"
      min={0}
      max={MAX_VISIT_MINUTES}
      aria-label={`Minutes at ${name}`}
      value={minutes}
      onChange={(event) => {
        const value = Math.round(event.target.valueAsNumber || 0);
        onChange(Math.min(MAX_VISIT_MINUTES, Math.max(0, value)));
      }}
      className="bg-mist h-9 w-16 rounded-lg px-2 text-center font-semibold tabular-nums"
    />
    min
  </label>
);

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
    className="text-ink-soft hover:text-ink grid size-11 place-items-center rounded-lg transition enabled:hover:scale-110 enabled:hover:bg-white disabled:opacity-25"
    {...props}
  >
    {children}
  </button>
);
