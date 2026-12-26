import { TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';

import { Button } from '../../components/button';
import { formatTime } from '../../lib/format';
import { atClockTime, dayOf, toClockTime } from './deadline';
import type { Day } from './deadline';
import { isSameTiming } from './draft-stops';
import type { TripTiming } from './draft-stops';

type Kind = 'now' | 'departAt' | 'arriveBy';

const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'now', label: 'Leave now' },
  { kind: 'departAt', label: 'Leave at' },
  { kind: 'arriveBy', label: 'Arrive by' },
];

interface Entry {
  kind: Kind;
  day: Day;
  /** Value of the time input, empty until a time is entered. */
  time: string;
}

interface WhenFieldProps {
  timing: TripTiming;
  isDisabled: boolean;
  onChange: (timing: TripTiming) => void;
}

function toEntry({ departAt, arriveBy }: TripTiming): Entry {
  const at = departAt ?? arriveBy;
  if (!at) return { kind: 'now', day: 'today', time: '' };
  return { kind: departAt ? 'departAt' : 'arriveBy', day: dayOf(at), time: toClockTime(at) };
}

/** When to leave or arrive. A time that has passed is reported, never moved to another day. */
export function WhenField({ timing, isDisabled, onChange }: WhenFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<{ entry: Entry; sent: TripTiming }>();
  // The assistant can change the times too, and then what was typed here no longer applies.
  const entry = draft && isSameTiming(draft.sent, timing) ? draft.entry : toEntry(timing);
  const { kind, day, time } = entry;
  const hasPassed = kind !== 'now' && time !== '' && !atClockTime(time, day);

  const update = (change: Partial<Entry>) => {
    const next = { ...entry, ...change };
    const at = next.kind === 'now' ? undefined : atClockTime(next.time, next.day);
    const sent = at ? { [next.kind]: at } : {};
    setDraft({ entry: next, sent });
    if (!isSameTiming(sent, timing)) onChange(sent);
  };

  return (
    <fieldset disabled={isDisabled} className="space-y-3">
      <legend className="sr-only">When are you going?</legend>
      <div className="border-line grid grid-cols-3 gap-1 rounded-2xl border bg-white p-1">
        {KINDS.map(({ kind: option, label }) => (
          <label key={option} className="cursor-pointer">
            <input
              type="radio"
              name={`${id}-kind`}
              className="peer sr-only"
              checked={kind === option}
              onChange={() => {
                update({ kind: option });
              }}
            />
            <span className="hover:bg-mist peer-checked:bg-mint peer-checked:text-route-deep peer-focus-visible:outline-route grid min-h-11 place-items-center rounded-xl px-2 text-center text-sm font-semibold transition-colors peer-focus-visible:outline-3">
              {label}
            </span>
          </label>
        ))}
      </div>
      {kind !== 'now' && (
        <div className="flex gap-2">
          <select
            aria-label="Day"
            value={day}
            onChange={(event) => {
              update({ day: event.target.value === 'tomorrow' ? 'tomorrow' : 'today' });
            }}
            className="border-line hover:border-ink-soft min-h-11 rounded-lg border bg-white px-3"
          >
            <option value="today">Today</option>
            <option value="tomorrow">Tomorrow</option>
          </select>
          <input
            type="time"
            aria-label={kind === 'departAt' ? 'Time to leave' : 'Time to arrive by'}
            value={time}
            onChange={(event) => {
              update({ time: event.target.value });
            }}
            className="border-line hover:border-ink-soft min-h-11 min-w-0 flex-1 rounded-lg border bg-white px-3 tabular-nums"
          />
        </div>
      )}
      <div role="status" className="empty:hidden">
        {hasPassed && (
          <div className="border-alert space-y-2 border-l-4 pl-3 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <TriangleAlert aria-hidden size={16} className="text-alert shrink-0" />
              {formatClockTime(time)} has already passed today.
            </p>
            <p>Pick a later time, or go tomorrow. Until then the trip starts now.</p>
            <Button
              variant="secondary"
              onClick={() => {
                update({ day: 'tomorrow' });
              }}
            >
              Tomorrow at {formatClockTime(time)}
            </Button>
          </div>
        )}
        {kind === 'arriveBy' && time === '' && (
          <p className="text-ink-soft text-sm">
            Enter a time, and I’ll work out when you should leave.
          </p>
        )}
      </div>
      {timing.departAt && timing.arriveBy && (
        <p className="flex items-center justify-between gap-2 text-sm">
          And be there by {formatTime(timing.arriveBy)}.
          <Button
            variant="quiet"
            aria-label="Clear arrival deadline"
            onClick={() => {
              onChange({ departAt: timing.departAt });
            }}
          >
            Clear
          </Button>
        </p>
      )}
    </fieldset>
  );
}

const formatClockTime = (time: string): string => {
  const at = atClockTime(time, 'tomorrow');
  return at ? formatTime(at) : time;
};
