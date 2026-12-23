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
      <p role="status" className="bg-shoal rounded-md p-3 text-sm">
        Saved as “{save.data.title}”.
      </p>
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (title.trim()) save.mutate({ ...request, title });
      }}
    >
      <label className="block text-sm font-semibold">
        Trip name
        <input
          value={title}
          maxLength={80}
          required
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          className="border-ink/40 mt-1 block min-h-11 w-full rounded-md border bg-white px-3 font-normal"
        />
      </label>
      {save.error && <ErrorNotice error={save.error} />}
      <Button type="submit" variant="secondary" disabled={save.isPending}>
        Save trip
      </Button>
    </form>
  );
}
