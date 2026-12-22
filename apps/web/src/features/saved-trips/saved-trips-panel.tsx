import { useState } from 'react';

import type { TripSummary } from '@app/contracts';

import { Button } from '../../components/button';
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
    <section aria-labelledby="saved-heading" className="space-y-4">
      <h2 id="saved-heading" className="text-lg font-semibold">
        Saved trips
      </h2>
      {error && <ErrorNotice error={error} />}
      {remove.error && <ErrorNotice error={remove.error} />}
      {data && trips.length === 0 && (
        <p className="text-ink-soft text-sm">Trips you save appear here.</p>
      )}
      <ul className="space-y-4">
        {trips.map((trip) => (
          <li key={trip.id} className="border-line space-y-2 border-t pt-3">
            <div className="text-sm">
              <p className="font-semibold">{trip.title}</p>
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

interface ConfirmButtonProps {
  label: string;
  accessibleLabel?: string;
  confirmLabel: string;
  disabled: boolean;
  onConfirm: () => void;
}

/** Deletion cannot be undone, so it takes a second, explicit press. */
function ConfirmButton({
  label,
  accessibleLabel = label,
  confirmLabel,
  disabled,
  onConfirm,
}: ConfirmButtonProps) {
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) {
    return (
      <Button
        variant="secondary"
        aria-label={accessibleLabel}
        disabled={disabled}
        onClick={() => {
          setIsAsking(true);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        autoFocus
        disabled={disabled}
        onClick={() => {
          setIsAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          setIsAsking(false);
        }}
      >
        Keep
      </Button>
    </div>
  );
}
