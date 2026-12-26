import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import type { RouteLeg, TravelMode } from '@app/contracts';

import { formatTime } from '../../lib/format';
import { legColor } from './leg-colors';
import { LegSummary } from './leg-summary';

interface TimelineRowProps {
  marker: ReactNode;
  heading: string;
  icon?: LucideIcon | undefined;
  /** Departure or arrival time, known only once a route exists. */
  time?: string | undefined;
  /** Journey that follows this row, with its position in the trip. */
  nextLeg?: { leg: RouteLeg; index: number; mode: TravelMode } | undefined;
  hasNext: boolean;
  children?: ReactNode;
}

/** One point on the trip line. The line is dashed until a route confirms the journey. */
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
          style={nextLeg && { borderColor: legColor(nextLeg.index) }}
          className={`absolute top-10 bottom-1 left-[1.125rem] -translate-x-1/2 border-l-4 ${
            nextLeg
              ? nextLeg.mode === 'drive'
                ? ''
                : 'border-dotted'
              : 'border-line border-dashed'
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
          <LegSummary leg={nextLeg.leg} mode={nextLeg.mode} color={legColor(nextLeg.index)} />
        )}
      </div>
    </div>
  );
}
