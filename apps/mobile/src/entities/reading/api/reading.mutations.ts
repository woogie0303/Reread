import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import type { ApiBook, ApiReadingDay } from '@/shared/api/types';
import { dayKey } from '@/shared/lib/date';
import { isResting } from '../lib/rest';
import { setJustSaved } from '../model/just-saved';
import type { ReadingWeek } from '../model/types';
import { readingKey } from './keys';
import { weekKey } from './reading.queries';

/** 저장하기 전의 자리. 저장하고 나면 서버의 값이 바뀌어 어디서 왔는지 알 수 없다. */
function before(client: QueryClient, bookId?: string) {
  const book = client
    .getQueryData<ApiBook[]>(['books', 'reading'])
    ?.find((row) => row._id === bookId);
  if (!book) return undefined;
  const week = client.getQueryData<ReadingWeek>(weekKey);
  return { page: book.currentPage, rested: isResting(book, week) };
}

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
    onMutate: () => before(client, bookId),
    onError: options.onError,
    onSuccess: (book, _page, was) => {
      if (was) {
        const on = book.currentPage > was.page;
        setJustSaved({
          bookId,
          day: dayKey(),
          from: was.page,
          to: book.currentPage,
          /** 쪽을 줄인 것은 오타 수정이지 다시 읽은 것이 아니다 */
          rested: on && was.rested,
        });
      }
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
    onMutate: ({ bookId }) => before(client, bookId),
    onSuccess: (_day, { bookId }, was) => {
      /** 쪽이 그대로라 책갈피는 움직이지 않는다 — 쉬다 온 독자만 반긴다 */
      if (bookId && was?.rested) {
        setJustSaved({
          bookId,
          day: dayKey(),
          from: was.page,
          to: was.page,
          rested: true,
        });
      }
      client.invalidateQueries({ queryKey: ['books'] });
      client.invalidateQueries({ queryKey: readingKey });
    },
  });
}

/**
 * 지난 날을 채운다. 하나씩 보내고, 도중에 막혀도 이미 채운 날은 남는다 — 같은 날을 다시
 * 보내도 하루라서 그대로 다시 누르면 된다.
 */
export function useFillReadingDays() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (days: string[]) => {
      for (const day of days) {
        await api<ApiReadingDay>('/reading/days', {
          method: 'POST',
          body: { day },
        });
      }
    },
    onSettled: () => client.invalidateQueries({ queryKey: readingKey }),
  });
}

/** 잘못 누른 표시를 뗀다. 쪽수나 문장으로 남은 날은 그대로 읽은 날이다. */
export function useDeleteReadingDay() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (day: string) =>
      api<ApiReadingDay>(`/reading/days/${day}`, { method: 'DELETE' }),
    onSuccess: () => {
      setJustSaved(null);
      return client.invalidateQueries({ queryKey: readingKey });
    },
  });
}
