import type { ApiBook } from '@/shared/api/types';
import { dayKey } from '@/shared/lib/date';
import type { ReadingWeek } from '../model/types';

/** 이만큼 기록이 없으면 쉬는 중이다 */
const REST_DAYS = 3;

/** 이번에 읽기 시작한 뒤로 편 적이 있는지 — 등록만 했거나 처음부터 다시 읽기로 한 책은 아니다 */
export function isOpened(book: Pick<ApiBook, 'lastReadAt' | 'startedAt'>) {
  if (!book.lastReadAt) return false;
  return (
    !book.startedAt || Date.parse(book.lastReadAt) > Date.parse(book.startedAt)
  );
}

/**
 * 오늘을 넣어 사흘 동안 읽은 날이 없는지. 다른 책을 읽은 날도 읽은 날이라 쉬는 것이 아니다.
 * 자리가 아니라 날짜로 찾는다 — 자정을 넘겨 켜 둔 앱은 마지막 칸이 어제다.
 */
export function isResting(
  book: Pick<ApiBook, 'lastReadAt' | 'startedAt'>,
  week: ReadingWeek | undefined,
  now = new Date(),
): boolean {
  if (!week || !isOpened(book)) return false;
  const recent = Array.from({ length: REST_DAYS }, (_, ago) =>
    dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago)),
  );
  return !week.bars.some((bar) => bar.read && recent.includes(bar.day));
}
