import { useQuery } from '@tanstack/react-query';

import { AddressSchema } from '@app/contracts';
import type { Address, LatLng } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

/** The address at a point. A failure only means that the point stays without a name. */
export const useAddress = (location: LatLng | undefined) =>
  useQuery({
    queryKey: ['address', location],
    queryFn: () =>
      apiRequest('/api/places/address', AddressSchema, { method: 'POST', body: { location } }),
    enabled: location !== undefined,
    staleTime: Infinity,
    retry: false,
  }).data;

/** Never presents the closest place as the exact address. */
export const addressName = ({ place, isExact }: Address): string =>
  isExact ? place.name : `Near ${place.name}`;
