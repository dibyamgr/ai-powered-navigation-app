import { useState } from 'react';

import type { RouteRequest } from '@app/contracts';

import { Button } from '../../components/button';
import { ErrorNotice } from '../../components/error-notice';
import { formatDate } from '../../lib/format';
import { useSaveTrip } from './use-saved-trips';

export function SaveTripForm({ request }: { request: RouteRequest }) {
  const [title, setTitle] = useState(() => `Trip on ${formatDate(new Date().toISOString())}`);
  const save = useSaveTrip();

  if (save.isSuccess) {
    return (
      <p role="status" className="text-open text-sm font-semibold">
        Saved as “{save.data.title}”.
      </p>
    );
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (title.trim()) save.mutate({ ...request, title });
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="Trip name"
          value={title}
          maxLength={80}
          required
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          className="border-line hover:border-ink-soft min-h-11 min-w-0 flex-1 rounded-lg border bg-white px-3"
        />
        <Button type="submit" variant="secondary" disabled={save.isPending}>
          Save trip
        </Button>
      </div>
      {save.error && <ErrorNotice error={save.error} />}
    </form>
  );
}
