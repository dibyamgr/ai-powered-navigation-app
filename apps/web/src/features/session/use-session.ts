import { queryOptions, useQuery } from '@tanstack/react-query';

import { SessionSchema } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: () => apiRequest('/api/session', SessionSchema, { method: 'POST' }),
  staleTime: Infinity,
  retry: 1,
});

export const useSession = () => useQuery(sessionQuery);
