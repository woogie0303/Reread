import { dayKey } from '@/shared/lib/date';

type Finished = { status: string; endedAt?: string; lastReadAt?: string };

/**
 * 책을 다 읽은 날과 그날 다 읽은 책들. 그날 기록이 없으면 그 전의 가장 가까운 읽은 날이고,
 * 이 앱에서 읽은 기록이 없는 책(예전에 읽은 책을 등록만 한 것)은 세지 않는다.
 *
 * `days`가 `until`까지만 담고 있으면 그 뒤에 다 읽은 책은 어느 날에 설지 아직 모른다 — 세지
 * 않는다. 알려면 `yearsAfter`의 해를 더 받아야 한다.
 */
export function finishedOn<T extends Finished>(
  days: string[],
  books: T[],
  until?: string,
): Map<string, T[]> {
  const houses = new Map<string, T[]>();
  for (const book of books) {
    if (book.status !== 'finished' || !book.endedAt || !book.lastReadAt)
      continue;
    const end = dayKey(new Date(book.endedAt));
    if (until && end > until) continue;
    const day = days.findLast((one) => one <= end);
    if (day) houses.set(day, [...(houses.get(day) ?? []), book]);
  }
  return houses;
}

/**
 * `until` 뒤에 다 읽었지만 마지막으로 읽은 것은 그 전인 책이 어느 날에 서는지 알려면 더
 * 받아야 하는 해. 12월 30일까지 읽고 1월 3일에 다 읽음을 눌렀으면, 그사이 다른 책을 읽은
 * 날이 있는지에 따라 집이 서는 해가 다르다.
 */
export function yearsAfter(books: Finished[], until: string): number[] {
  const from = Number(until.slice(0, 4));
  let to = from;
  for (const book of books) {
    if (book.status !== 'finished' || !book.endedAt || !book.lastReadAt)
      continue;
    if (dayKey(new Date(book.lastReadAt)) > until) continue;
    to = Math.max(to, new Date(book.endedAt).getFullYear());
  }
  return Array.from({ length: to - from }, (_, i) => from + 1 + i);
}
