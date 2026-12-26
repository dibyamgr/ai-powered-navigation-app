import { Clock, TriangleAlert } from 'lucide-react';

import type { RoutePlan } from '@app/contracts';

import { formatTime } from '../../lib/format';
import type { TripTiming } from './draft-stops';
import {
  describeMargin,
  describeSlack,
  formatDeadline,
  relaxedDeadline,
  removedNames,
} from './deadline';

export interface TripRevision {
  removeStops: number[];
  timing: TripTiming;
}

interface DeadlineOptionsProps {
  route: RoutePlan;
  isDisabled?: boolean;
  onRevise: (revision: TripRevision) => void;
}

/** Calculated changes that would help a late trip. Nothing changes until one is chosen. */
export function DeadlineOptions({ route, isDisabled = false, onRevise }: DeadlineOptionsProps) {
  const { deadline } = route;
  const arriveAt = route.legs.at(-1)?.arriveAt;
  if (!deadline || !arriveAt || deadline.slackSeconds >= 0) return null;
  const later = relaxedDeadline(arriveAt);
  const departAt = route.departure === 'chosen' ? route.departAt : undefined;
  return (
    <ul aria-label="Ways to arrive on time" className="space-y-2">
      {deadline.leaveBy && (
        <li>
          <Choice
            title={`Leave at ${formatDeadline(deadline.leaveBy)} instead`}
            detail="Keeps every stop and arrives on time"
            isDisabled={isDisabled}
            onSelect={() => {
              // Without a departure, the server works out the latest one that is on time.
              onRevise({ removeStops: [], timing: { arriveBy: deadline.at } });
            }}
          />
        </li>
      )}
      {deadline.alternatives.map((option) => (
        <li key={option.removeStops.join()}>
          <Choice
            title={`Leave out ${removedNames(route, option)}`}
            detail={`Arrive ${formatTime(option.arriveAt)}, ${describeMargin(option.slackSeconds)}`}
            isDisabled={isDisabled}
            onSelect={() => {
              onRevise({
                removeStops: option.removeStops,
                timing: { departAt, arriveBy: deadline.at },
              });
            }}
          />
        </li>
      ))}
      <li>
        <Choice
          title={`Arrive by ${formatDeadline(later)} instead`}
          detail="Keeps every stop"
          isDisabled={isDisabled}
          onSelect={() => {
            onRevise({ removeStops: [], timing: { departAt, arriveBy: later } });
          }}
        />
      </li>
    </ul>
  );
}

export function DeadlineStatus({ slackSeconds, at }: { slackSeconds: number; at: string }) {
  const isLate = slackSeconds < 0;
  const Icon = isLate ? TriangleAlert : Clock;
  return (
    <p
      className={`flex items-center gap-2 text-sm font-semibold ${isLate ? 'text-alert' : 'text-open'}`}
    >
      <Icon aria-hidden size={16} className="shrink-0" />
      {describeSlack(slackSeconds, at)}
    </p>
  );
}

interface ChoiceProps {
  title: string;
  detail: string;
  isDisabled: boolean;
  onSelect: () => void;
}

const Choice = ({ title, detail, isDisabled, onSelect }: ChoiceProps) => (
  <button
    type="button"
    disabled={isDisabled}
    onClick={onSelect}
    className="border-line hover:border-route min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-left transition-colors disabled:opacity-50"
  >
    <span className="block leading-snug font-bold">{title}</span>
    <span className="text-ink-soft block text-sm tabular-nums">{detail}</span>
  </button>
);
