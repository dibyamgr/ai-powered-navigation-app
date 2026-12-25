import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { SavedPlaceListSchema, SavedPlaceSchema } from '@app/contracts';
import type { SavePlaceRequest } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

const PLACES_KEY = ['saved-places'];

export const useSavedPlaces = (enabled: boolean) =>
  useQuery({
    queryKey: PLACES_KEY,
    queryFn: () => apiRequest('/api/saved-places', SavedPlaceListSchema),
    enabled,
    // Every read looks the places up again, which is a paid request for each of them.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

export function useSavePlace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: SavePlaceRequest) =>
      apiRequest('/api/saved-places', SavedPlaceSchema, { method: 'POST', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: PLACES_KEY }),
  });
}

export function useDeleteSavedPlace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/saved-places/${id}`, z.undefined(), { method: 'DELETE' }),
    onSettled: () => client.invalidateQueries({ queryKey: PLACES_KEY }),
  });
}
