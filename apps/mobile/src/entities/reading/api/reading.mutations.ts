import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import type { ApiBook, ApiReadingDay } from '@/shared/api/types';
import { readingKey } from './keys';

/**
 * `onError`는 여기(훅)에 넘긴다. `mutate`에 넘긴 콜백은 화면이 사라지면 불리지 않는데,
 * 문장을 담는 화면은 진도를 보내자마자 떠난다.
 */
export function usePatchProgress(
  bookId: string,
  options: { onError?: (error: Error) => void } = {},
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (currentPage: number) =>
      api<ApiBook>(`/books/${bookId}`, {
        method: 'PATCH',
        body: { currentPage },
      }),
    onError: options.onError,
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['books'] });
      client.invalidateQueries({ queryKey: readingKey });
    },
  });
}

/** 쪽수 없이 읽은 날로 남긴다. 하루에 몇 번을 눌러도 하루다. */
export function usePostReadingDay() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { day: string; bookId?: string }) =>
      api<ApiReadingDay>('/reading/days', { method: 'POST', body }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['books'] });
      client.invalidateQueries({ queryKey: readingKey });
    },
  });
}

/** 잘못 누른 표시를 뗀다. 쪽수나 문장으로 남은 날은 그대로 읽은 날이다. */
export function useDeleteReadingDay() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (day: string) =>
      api<ApiReadingDay>(`/reading/days/${day}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: readingKey }),
  });
}
