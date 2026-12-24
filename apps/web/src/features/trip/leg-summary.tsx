import { Bus, ChevronRight, Footprints } from 'lucide-react';

import type { RouteLeg, TransitSegment, TravelMode } from '@app/contracts';

import { formatDistance, formatDuration, formatTime } from '../../lib/format';
import { actualMode, TRAVEL_MODES } from './travel-modes';

interface LegSummaryProps {
  leg: RouteLeg;
  mode: TravelMode;
  color: string;
}

/** The journey between two points of the timeline. */
export function LegSummary({ leg, mode, color }: LegSummaryProps) {
  const { icon: Icon } = TRAVEL_MODES[actualMode(mode, [leg])];
  const rides = leg.segments?.filter((segment) => segment.kind === 'ride') ?? [];
  return (
    <div className="mt-3 space-y-1.5 text-sm">
      <p className="flex items-center gap-2 font-semibold tabular-nums" style={{ color }}>
        <Icon aria-hidden size={16} />
        {formatDuration(leg.travelSeconds)}, {formatDistance(leg.distanceMeters)}
      </p>
      {rides.length > 0 && leg.segments && <Segments segments={leg.segments} />}
      {rides.map(({ line, towards, from, departAt }) => (
        <p key={`${line}-${departAt}`} className="text-ink-soft">
          Bus {line} {towards && `to ${towards} `}leaves {from} at {formatTime(departAt)}
        </p>
      ))}
      {mode === 'transit' && rides.length === 0 && (
        <p className="text-ink-soft">No bus helps here at this time, so this part is a walk.</p>
      )}
    </div>
  );
}

const Segments = ({ segments }: { segments: TransitSegment[] }) => (
  <ul aria-label="Steps" className="flex flex-wrap items-center gap-1">
    {segments.map((segment, index) =>
      segment.kind === 'wait' ? null : (
        <li key={index} className="flex items-center gap-1">
          {index > 0 && <ChevronRight aria-hidden size={14} className="text-ink-soft" />}
          <span
            className={`flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold ${
              segment.kind === 'ride' ? 'bg-ink text-white' : 'bg-mist'
            }`}
          >
            {segment.kind === 'ride' ? (
              <>
                <Bus aria-hidden size={14} />
                <span className="sr-only">Bus </span>
                {segment.line}
              </>
            ) : (
              <>
                <Footprints aria-hidden size={14} />
                <span className="sr-only">Walk </span>
                {formatDuration(segment.seconds)}
              </>
            )}
          </span>
        </li>
      ),
    )}
  </ul>
);
