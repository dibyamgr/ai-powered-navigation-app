import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { z } from 'zod';

import { SavedTripSchema, TripListSchema, TripSummarySchema } from '@app/contracts';
import type { SaveTripRequest } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

const TRIPS_KEY = ['trips'];

export const fetchTrip = (id: string) => apiRequest(`/api/trips/${id}`, SavedTripSchema);

export const useSavedTrips = (enabled: boolean) =>
  useQuery({
    queryKey: TRIPS_KEY,
    queryFn: () => apiRequest('/api/trips', TripListSchema),
    enabled,
  });

export function useSaveTrip() {
  const client = useQueryClient();
  const attempt = useRef<{ key: string; body: string } | undefined>(undefined);

  return useMutation({
    mutationFn: (trip: SaveTripRequest) => {
      // A retry of the same trip reuses its key, so a lost reply cannot create a duplicate.
      const body = JSON.stringify(trip);
      if (attempt.current?.body !== body) attempt.current = { key: crypto.randomUUID(), body };
      return apiRequest('/api/trips', TripSummarySchema, {
        method: 'POST',
        body: trip,
        headers: { 'Idempotency-Key': attempt.current.key },
      });
    },
    onSuccess: () => {
      attempt.current = undefined;
      return client.invalidateQueries({ queryKey: TRIPS_KEY });
    },
  });
}

/** Deletes this visitor with all trips and records. The caller then needs a new session. */
export const useDeleteAllData = (onDeleted: () => void) =>
  useMutation({
    mutationFn: () => apiRequest('/api/session', z.undefined(), { method: 'DELETE' }),
    onSuccess: onDeleted,
  });

/** Deletes one trip, or every trip when no ID is given. */
export function useDeleteTrips() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) =>
      apiRequest(id ? `/api/trips/${id}` : '/api/trips', z.undefined(), { method: 'DELETE' }),
    onSettled: () => client.invalidateQueries({ queryKey: TRIPS_KEY }),
  });
}
