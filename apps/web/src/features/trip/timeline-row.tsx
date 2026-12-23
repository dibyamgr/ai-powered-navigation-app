import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import type { RouteLeg } from '@app/contracts';

import { formatDistance, formatDuration, formatTime } from '../../lib/format';

interface TimelineRowProps {
  marker: ReactNode;
  heading: string;
  icon?: LucideIcon | undefined;
  /** Departure or arrival time, known only once a route exists. */
  time?: string | undefined;
  /** Drive that follows this row. */
  nextLeg?: RouteLeg | undefined;
  hasNext: boolean;
  children?: ReactNode;
}

/** One point on the trip line. The line is dashed until a route confirms the drive. */
export function TimelineRow({
  marker,
  heading,
  icon: Icon,
  time,
  nextLeg,
  hasNext,
  children,
}: TimelineRowProps) {
  return (
    <div className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3">
      {hasNext && (
        <span
          aria-hidden
          className={`absolute top-10 bottom-1 left-[1.125rem] -translate-x-1/2 border-l-[3px] ${
            nextLeg ? 'border-route-bright' : 'border-line border-dashed'
          }`}
        />
      )}
      <div className="grid h-9 w-9 place-items-center">{marker}</div>
      <div className={`min-w-0 pt-1.5 ${hasNext ? 'pb-5' : ''}`}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="leading-snug font-bold">
            {Icon && <Icon aria-hidden size={16} className="mr-1.5 inline align-[-0.15em]" />}
            {heading}
          </p>
          {time && <p className="shrink-0 font-bold tabular-nums">{formatTime(time)}</p>}
        </div>
        {children}
        {nextLeg && (
          <p className="text-route-deep mt-3 text-sm font-semibold tabular-nums">
            {formatDuration(nextLeg.travelSeconds)}, {formatDistance(nextLeg.distanceMeters)}
          </p>
        )}
      </div>
    </div>
  );
}
