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
    <section aria-label="Saved trips" className="space-y-4">
      {error && <ErrorNotice error={error} />}
      {remove.error && <ErrorNotice error={remove.error} />}
      {data && trips.length === 0 && (
        <p className="text-ink-soft text-sm">
          Trips you save appear here. Plan a route, then choose Save trip.
        </p>
      )}
      <ul className="divide-line divide-y">
        {trips.map((trip) => (
          <li key={trip.id} className="space-y-3 py-4 first:pt-0">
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
