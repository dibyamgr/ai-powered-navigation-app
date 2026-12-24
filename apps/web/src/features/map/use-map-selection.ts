import { useQuery } from '@tanstack/react-query';

import { PlaceSchema } from '@app/contracts';
import type { LatLng } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

/** What was tapped on the map. */
export type MapSelection = { type: 'place'; placeId: string } | { type: 'point'; location: LatLng };

/** Details come from the server, so that a tapped place is as trustworthy as a searched one. */
export const usePlaceDetails = (placeId: string | undefined) =>
  useQuery({
    queryKey: ['place', placeId],
    queryFn: () =>
      apiRequest('/api/places/lookup', PlaceSchema, { method: 'POST', body: { placeId } }),
    enabled: placeId !== undefined,
    // Opening hours change slowly, and every lookup is a paid request.
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
