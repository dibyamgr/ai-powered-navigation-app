import { useQuery } from '@tanstack/react-query';

import { SessionSchema } from '@app/contracts';

import { apiRequest } from '../../lib/api-client';

export const useSession = () =>
  useQuery({
    queryKey: ['session'],
    queryFn: () => apiRequest('/api/session', SessionSchema, { method: 'POST' }),
    staleTime: Infinity,
    retry: 1,
  });
