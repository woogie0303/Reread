import { useQuery } from '@tanstack/react-query';
import { api, ApiError, Unauthenticated } from '@/shared/api/client';
import type { ApiBook, BookStatus, Genre } from '@/shared/api/types';
import type { Book } from '../model/types';
import { booksKey } from './keys';

/**
 * 서버의 책을 화면이 쓰는 모양으로 옮긴다.
 *
 * 책등 색이 비어 오는 경우가 있다(직접 등록한 책). 그때도 그라디언트는
 * 있어야 한다 — 라벨 없이 출처를 말하는 일을 이 색이 하기 때문이다.
 */
export function toBook(raw: ApiBook): Book {
  const [from, to] = raw.spine.length >= 2 ? raw.spine : DEFAULT_SPINE;
  return {
    id: raw._id,
    title: raw.title,
    author: raw.author,
    pages: raw.pages ?? 0,
    currentPage: raw.currentPage,
    cover: raw.cover,
    coverArt: raw.coverArt ?? undefined,
    genre: raw.genre,
    pinned: raw.pinned,
    status: statusOf(raw),
    lastReadAt: raw.lastReadAt,
    endedAt: raw.finishedAt ?? raw.stoppedAt,
    spine: [from, to] as const,
    primer: undefined,
  };
}

function statusOf(raw: ApiBook): BookStatus {
  return raw.status ?? (raw.finishedAt ? 'finished' : 'reading');
}

const DEFAULT_SPINE = ['#8E9AAF', '#5C6784'] as const;

export function useGetBooks() {
  return useQuery({
    queryKey: booksKey,
    queryFn: async () => (await api<ApiBook[]>('/books')).map(toBook),
  });
}

export function useGetBook(id?: string) {
  return useQuery({
    queryKey: [...booksKey, id],
    enabled: Boolean(id),
    queryFn: async () => toBook(await api<ApiBook>(`/books/${id}`)),
  });
}

/** 읽고 있는 책의 원본 목록. 고정을 바꾸는 일이 이 캐시를 먼저 고친다(`usePinBook`). */
export const readingBooksKey = [...booksKey, 'reading'] as const;

/**
 * 읽고 있는 책들. 맨 앞은 고정한 책, 없으면 가장 최근에 **읽은** 책이다. 아직 안 읽은 책은
 * 등록한 때로 견주어, 새로 들인 책도 바로 맨 앞에 온다. 나머지도 같은 순서다.
 */
export function useGetReadingBooks() {
  return useQuery({
    queryKey: readingBooksKey,
    /** `finished=false`에는 그만 읽은 책도 들어온다 — 읽는 중인 책만 남긴다 */
    queryFn: async () =>
      (await api<ApiBook[]>('/books?finished=false')).filter(
        (book) => statusOf(book) === 'reading',
      ),
    select: lineUp,
  });
}

function lineUp(books: ApiBook[]) {
  const sorted = [...books].sort((a, b) => since(b) - since(a));
  const hero = sorted.find((book) => book.pinned) ?? sorted[0];
  return (hero ? [hero, ...sorted.filter((book) => book !== hero)] : []).map(
    (raw) => ({ book: toBook(raw), progress: raw }),
  );
}

export function useCurrentBook() {
  const query = useGetReadingBooks();
  return { ...query, data: query.data ? (query.data[0] ?? null) : undefined };
}

export type BookSearchResult = {
  title: string;
  author: string;
  pages?: number;
  cover?: string;
  publisher?: string;
  genre?: Genre;
};

export function useGetBookSearch(query: string) {
  return useQuery({
    queryKey: [...booksKey, 'search', query],
    enabled: query.trim().length > 0,
    queryFn: () =>
      api<BookSearchResult[]>(
        `/books/search?q=${encodeURIComponent(query.trim())}`,
      ),
    /**
     * 막혔다는 답(503)과 너무 흔한 말(422)은 다시 묻지 않는다 — 서버가 이미 기다린 답이라, 또
     * 물으면 막혔다는 말이 27초 뒤에 뜬다. 답을 아예 못 받은 것은 두 번 더 묻는다.
     */
    retry: (count, error) =>
      !(error instanceof Unauthenticated) &&
      !(error instanceof ApiError && [422, 503].includes(error.status)) &&
      count < 2,
    staleTime: 60_000,
  });
}

function since(book: ApiBook): number {
  const at = book.lastReadAt ?? book.createdAt ?? book.startedAt;
  return at ? new Date(at).getTime() : 0;
}
