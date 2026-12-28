import { useQueries, useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import type { ApiReadingDay } from '@/shared/api/types';
import { dayKey, weekdayOf } from '@/shared/lib/date';
import type { GenreShare, ReadingRecord, ReadingWeek } from '../model/types';
import { readingKey } from './keys';

type ApiGenreStat = { genre: string; pages: number };

type ApiWeek = {
  days: ApiReadingDay[];
  /** 옛 서버는 보내지 않는다 */
  fillable?: string[];
};

/** 서버의 하루를 화면의 하루로. `day`와 `read`가 없는 옛 서버면 시각과 쪽수로 짐작한다. */
function toRecord(raw: ApiReadingDay): ReadingRecord {
  return {
    day: raw.day ?? dayKey(new Date(raw.date)),
    pages: raw.pages,
    read: raw.read ?? raw.pages > 0,
    sources: raw.sources ?? (raw.pages > 0 ? ['pages'] : []),
  };
}

export function useGetReadingWeek() {
  return useQuery({
    queryKey: [...readingKey, 'week'],
    queryFn: async (): Promise<ReadingWeek> => {
      const week = await api<ApiWeek>('/reading/week');
      const days = week.days.map(toRecord);
      const most = Math.max(1, ...days.map((day) => day.pages));
      const total = days.reduce((sum, day) => sum + day.pages, 0);
      const monthLabel = `${new Date().getMonth() + 1}월`;
      const today = dayKey();

      return {
        monthLabel,
        days: days.filter((day) => day.read).length,
        pages: total,
        fillable: week.fillable ?? [],
        bars: days.map((one) => ({
          ...one,
          label: one.day === today ? '오늘' : weekdayOf(one.day),
          amount: one.pages / most,
          today: one.day === today,
        })),
      };
    },
  });
}

/** 가장 최근에 읽은 서른 날('YYYY-MM-DD'), 오래된 날부터. 홈의 마당이 쓴다. */
export function useGetRecentDays({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: [...readingKey, 'recent'],
    enabled,
    queryFn: async () =>
      (await api<ApiReadingDay[]>('/reading/recent')).map(
        (row) => row.day ?? dayKey(new Date(row.date)),
      ),
  });
}

export function useGetGenreStats() {
  return useQuery({
    queryKey: [...readingKey, 'genres'],
    queryFn: async (): Promise<GenreShare[]> => {
      const rows = await api<ApiGenreStat[]>('/reading/genres');
      const total = rows.reduce((sum, row) => sum + row.pages, 0);
      const [known, unknown] = partition(
        rows,
        (row) => row.genre !== '장르 없음',
      );
      return [...known, ...unknown].map((row) => ({
        genre: row.genre,
        pages: row.pages,
        ratio: total > 0 ? row.pages / total : 0,
      }));
    },
  });
}

function partition<T>(items: T[], test: (item: T) => boolean): [T[], T[]] {
  const yes: T[] = [];
  const no: T[] = [];
  for (const item of items) (test(item) ? yes : no).push(item);
  return [yes, no];
}

export function useGetReadingRange() {
  return useQuery({
    queryKey: [...readingKey, 'range'],
    queryFn: async () => {
      const range = await api<{ first: string; last: string }>(
        '/reading/range',
      );
      const first = new Date(range.first);
      const last = new Date(range.last);
      return {
        first: { year: first.getFullYear(), month: first.getMonth() + 1 },
        last: { year: last.getFullYear(), month: last.getMonth() + 1 },
      };
    },
  });
}

/** 그 해들의 읽은 날, 오래된 날부터. 연말을 걸치는 주는 두 해를 받는다. */
export function useGetReadingYears(years: number[]) {
  return useQueries({
    queries: years.map((year) => ({
      queryKey: [...readingKey, 'year', year],
      queryFn: async () =>
        (await api<ApiReadingDay[]>(`/reading/year?year=${year}`)).map(
          toRecord,
        ),
    })),
    combine: (results) => ({
      days: results.every((one) => one.data)
        ? results.flatMap((one) => one.data ?? [])
        : undefined,
      error: results.find((one) => one.error)?.error ?? null,
      refetch: () => results.forEach((one) => void one.refetch()),
    }),
  });
}
