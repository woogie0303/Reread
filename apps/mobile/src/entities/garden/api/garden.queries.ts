import { useQuery } from '@tanstack/react-query';

import { api } from '@/shared/api/client';
import type { Garden } from '../model/types';
import { gardenKey } from './keys';

export function useGetGarden({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: gardenKey,
    enabled,
    queryFn: () => api<Garden>('/garden', { timeoutMs: 15_000 }),
  });
}
