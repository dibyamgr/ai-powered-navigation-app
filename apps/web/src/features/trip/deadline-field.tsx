import { useId } from 'react';

import { Button } from '../../components/button';
import { formatTime } from '../../lib/format';
import { formatDeadline, nextClockTime, toClockTime } from './deadline';

interface DeadlineFieldProps {
  arriveBy: string | undefined;
  onChange: (arriveBy: string | undefined) => void;
}

export function DeadlineField({ arriveBy, onChange }: DeadlineFieldProps) {
  const id = useId();
  /** Names the day when the time alone could be misread. */
  const label = arriveBy && formatDeadline(arriveBy);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor={id} className="font-bold">
        Arrive by
      </label>
      <input
        id={id}
        type="time"
        value={arriveBy ? toClockTime(arriveBy) : ''}
        onChange={(event) => {
          onChange(nextClockTime(event.target.value));
        }}
        className="border-line hover:border-ink-soft min-h-11 rounded-lg border bg-white px-3 tabular-nums"
      />
      {arriveBy ? (
        <>
          {label !== formatTime(arriveBy) && <span className="text-ink-soft text-sm">{label}</span>}
          <Button
            variant="quiet"
            aria-label="Remove arrival deadline"
            onClick={() => {
              onChange(undefined);
            }}
          >
            Clear
          </Button>
        </>
      ) : (
        <span className="text-ink-soft text-sm">Optional</span>
      )}
    </div>
  );
}
