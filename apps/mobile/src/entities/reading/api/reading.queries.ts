import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import type { ApiReadingDay } from '@/shared/api/types';
import { dateOfDay, dayKey } from '@/shared/lib/date';
import type {
  GenreShare,
  ReadingCalendarDay,
  ReadingWeek,
} from '../model/types';
import { readingKey } from './keys';

type ApiGenreStat = { genre: string; pages: number };

type ApiWeek = {
  days: ApiReadingDay[];
  /** 옛 서버는 보내지 않는다 */
  fillable?: string[];
};

/** 서버의 하루를 화면의 하루로. `day`와 `read`가 없는 옛 서버면 시각과 쪽수로 짐작한다. */
function toDay(raw: ApiReadingDay): ReadingCalendarDay {
  return {
    date: raw.day ? dateOfDay(raw.day) : new Date(raw.date),
    pages: raw.pages,
    read: raw.read ?? raw.pages > 0,
    sources: raw.sources ?? (raw.pages > 0 ? ['pages'] : []),
  };
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export const weekKey = [...readingKey, 'week'] as const;

export function useGetReadingWeek() {
  return useQuery({
    queryKey: weekKey,
    queryFn: async (): Promise<ReadingWeek> => {
      const week = await api<ApiWeek>('/reading/week');
      const days = week.days.map(toDay);
      const most = Math.max(1, ...days.map((day) => day.pages));
      const total = days.reduce((sum, day) => sum + day.pages, 0);
      const monthLabel = `${new Date().getMonth() + 1}월`;
      const today = dayKey();

      return {
        monthLabel,
        days: days.filter((day) => day.read).length,
        pages: total,
        fillable: week.fillable ?? [],
        bars: days.map((day) => {
          const key = dayKey(day.date);
          return {
            day: key,
            label: key === today ? '오늘' : WEEKDAYS[day.date.getDay()],
            amount: day.pages / most,
            pages: day.pages,
            read: day.read,
            sources: day.sources,
            today: key === today,
          };
        }),
      };
    },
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

export function useGetReadingMonth(year: number, month: number) {
  return useQuery({
    queryKey: [...readingKey, 'days', year, month],
    queryFn: async (): Promise<ReadingCalendarDay[]> => {
      const rows = await api<ApiReadingDay[]>(
        `/reading/days?year=${year}&month=${month}`,
      );
      return rows.map(toDay);
    },
  });
}
