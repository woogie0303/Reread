import { useQuery } from '@tanstack/react-query';

import { api } from '@/shared/api/client';

type ApiFeatures = { bookmarkHome?: boolean };

export const featuresKey = ['features'] as const;

/** 이만큼 답이 없으면 꺼진 것으로 본다 — 홈이 이 값을 기다린다 */
const WAIT = 5_000;

/**
 * 서버에서 끄고 켜는 화면. **못 받으면 꺼진 것이다** — 문제가 생겨 끄려는 때가 바로
 * 서버가 온전하지 않은 때다. 꺼지면 홈은 책갈피가 없던 모습으로 돌아가고 기록은 그대로 남는다.
 */
export function useFeatures() {
  const { data, isFetched } = useQuery({
    queryKey: featuresKey,
    queryFn: () =>
      api<ApiFeatures>('/features', { anonymous: true, timeoutMs: WAIT }),
    retry: false,
    staleTime: 10 * 60_000,
  });
  /**
   * 기다리는 것은 첫 답(실패도 답이다)까지다. `isPending`은 못 받은 값을 다시 물을 때마다
   * 켜져서, 그걸로 기다리면 이미 그린 홈이 도는 표시로 바뀐다.
   */
  return { bookmarkHome: data?.bookmarkHome === true, isWaiting: !isFetched };
}
