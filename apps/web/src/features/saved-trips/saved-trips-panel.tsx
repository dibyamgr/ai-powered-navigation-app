import type { TripSummary } from '@app/contracts';

import { Button } from '../../components/button';
import { ConfirmButton } from '../../components/confirm-button';
import { ErrorNotice } from '../../components/error-notice';
import { formatDate } from '../../lib/format';
import { useDeleteTrips, useSavedTrips } from './use-saved-trips';

interface SavedTripsPanelProps {
  hasSession: boolean;
  isOpening: boolean;
  onOpen: (trip: TripSummary) => void;
}

export function SavedTripsPanel({ hasSession, isOpening, onOpen }: SavedTripsPanelProps) {
  const { data, error } = useSavedTrips(hasSession);
  const remove = useDeleteTrips();
  const trips = data?.trips ?? [];

  return (
    <section aria-label="Saved trips" className="space-y-3">
      <h3 className="font-bold">Saved trips</h3>
      {error && <ErrorNotice error={error} />}
      {remove.error && <ErrorNotice error={remove.error} />}
      {data && trips.length === 0 && (
        <p className="text-ink-soft text-sm">
          Trips you save appear here. Plan a route, then choose Save trip.
        </p>
      )}
      <ul className="divide-line divide-y">
        {trips.map((trip) => (
          <li
            key={trip.id}
            className="hover:bg-mist -mx-2 space-y-3 rounded-xl px-2 py-4 transition-colors"
          >
            <div className="text-sm">
              <p className="text-base leading-snug font-bold">{trip.title}</p>
              <p className="text-ink-soft">
                {trip.stopCount === 1 ? '1 place' : `${trip.stopCount} places`}, saved{' '}
                {formatDate(trip.createdAt)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                aria-label={`Open ${trip.title}`}
                disabled={isOpening}
                onClick={() => {
                  onOpen(trip);
                }}
              >
                Open
              </Button>
              <ConfirmButton
                label="Delete"
                accessibleLabel={`Delete ${trip.title}`}
                confirmLabel="Delete this trip"
                disabled={remove.isPending}
                onConfirm={() => {
                  remove.mutate(trip.id);
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {trips.length > 1 && (
        <ConfirmButton
          label="Delete all trips"
          confirmLabel={`Delete all ${trips.length} trips`}
          disabled={remove.isPending}
          onConfirm={() => {
            remove.mutate(undefined);
          }}
        />
      )}
    </section>
  );
}
