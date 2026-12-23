import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { api } from '@/shared/api/client';
import type { ApiBook, Genre } from '@/shared/api/types';
import { spineFor } from '../lib/spine';
import { readingBooksKey } from './book.queries';
import { booksKey } from './keys';

export function useCreateBook() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      title: string;
      author: string;
      pages?: number;
      currentPage?: number;
      cover?: string;
      genre?: Genre;
    }) => {
      const [from, to] = spineFor(input.title);
      return api<ApiBook>('/books', {
        method: 'POST',
        body: {
          ...input,
          spine: [from, to],
          startedAt: new Date().toISOString(),
        },
      });
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: booksKey });
      client.invalidateQueries({ queryKey: ['reading'] });
    },
  });
}

export function useUpdateBook(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: {
      title?: string;
      author?: string;
      /** null이면 전체 쪽수를 지운다 — 빼고 보내면 '안 고침'이다 */
      pages?: number | null;
      currentPage?: number;
      genre?: Genre;
      pinned?: boolean;
    }) => api<ApiBook>(`/books/${id}`, { method: 'PATCH', body: patch }),
    /**
     * 새 목록을 받을 때까지 기다린다(돌려준 Promise가 끝나야 요청이 끝난 것이 된다).
     * 안 기다리면 책 화면의 핀이 '고정 중'으로 찼다가, 요청이 끝난 순간 아직 옛 목록이라
     * 비었다가, 새 목록이 오면 다시 차서 깜박였다.
     */
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: booksKey }),
        client.invalidateQueries({ queryKey: ['reading'] }),
      ]),
  });
}

const PIN = ['pin-book'];
const pinned = (books: ApiBook[] | undefined, id: string) =>
  books?.map((book) => ({ ...book, pinned: book._id === id }));

/**
 * 읽는 책을 홈 맨 위에 고정한다. 한 독자에 한 권이라 앞의 고정은 풀린다. 홈의 표지가
 * 누르는 즉시 바뀌어야 해서 목록부터 고치고, 저장하지 못하면 앞의 책으로 되돌린다.
 *
 * 잇달아 고르면 앞의 요청이 끝난 뒤에 보낸다. 되돌릴 자리는 화면에 먼저 보인 책이 아니라
 * 마지막으로 **저장된** 목록이고, 뒤에 고른 것이 남아 있으면 되돌리지 않는다.
 */
export function usePinBook(options: { onError?: (error: Error) => void } = {}) {
  const client = useQueryClient();
  const saved = useRef<ApiBook[]>(undefined);
  /** 끝나는 중인 자신까지 하나로 센다 */
  const isLast = () => client.isMutating({ mutationKey: PIN }) === 1;
  return useMutation({
    mutationKey: PIN,
    scope: { id: PIN[0] },
    mutationFn: (id: string) =>
      api<ApiBook>(`/books/${id}`, { method: 'PATCH', body: { pinned: true } }),
    onMutate: async (id) => {
      const first = isLast();
      await client.cancelQueries({ queryKey: readingBooksKey });
      const books = client.getQueryData<ApiBook[]>(readingBooksKey);
      if (first) saved.current = books;
      client.setQueryData(readingBooksKey, pinned(books, id));
    },
    onSuccess: (_book, id) => {
      saved.current = pinned(saved.current, id);
    },
    onError: (error) => {
      if (isLast() && saved.current)
        client.setQueryData(readingBooksKey, saved.current);
      options.onError?.(error);
    },
    onSettled: () => {
      if (isLast()) return client.invalidateQueries({ queryKey: booksKey });
    },
  });
}

/**
 * 다 읽음(finish) · 그만 읽기(stop) · 둘을 되돌려 이어 읽기(resume) · 처음부터 다시
 * 읽기(reread). 진도를 0으로 돌리는 것은 `reread`뿐이다 — 쪽수를 앞으로 고치는 일은
 * 오타를 바로잡는 것이라 다시 읽기로 세지 않는다.
 */
export type BookStatusAction = 'finish' | 'stop' | 'resume' | 'reread';

export function usePostBookStatus(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: BookStatusAction) =>
      api<ApiBook>(`/books/${id}/${action}`, { method: 'POST' }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: booksKey }),
        client.invalidateQueries({ queryKey: ['reading'] }),
      ]),
  });
}

export function useDeleteBook() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ deletedSentences: number }>(`/books/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      for (const key of [
        booksKey,
        ['reading'],
        ['sentences'],
        ['items'],
        ['asks'],
      ]) {
        client.invalidateQueries({ queryKey: key });
      }
    },
  });
}
