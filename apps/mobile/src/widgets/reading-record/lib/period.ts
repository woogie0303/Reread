import { addDays } from '@/shared/lib/date';

export type View = 'week' | 'month' | 'year';

/** 읽기 기록이 보여 주는 기간. 주는 `end`까지의 이레다. */
export type Period =
  | { view: 'week'; end: string }
  | { view: 'month'; year: number; month: number }
  | { view: 'year'; year: number };

const two = (n: number) => String(n).padStart(2, '0');
const yearOf = (day: string) => Number(day.slice(0, 4));
const monthOf = (day: string) => Number(day.slice(5, 7));

/** 오늘이 든 기간 */
export function periodAt(view: View, today: string): Period {
  if (view === 'week') return { view, end: today };
  if (view === 'month')
    return { view, year: yearOf(today), month: monthOf(today) };
  return { view, year: yearOf(today) };
}

/** 첫날과 마지막 날 */
export function boundsOf(period: Period): [string, string] {
  if (period.view === 'week') return [addDays(period.end, -6), period.end];
  if (period.view === 'year')
    return [`${period.year}-01-01`, `${period.year}-12-31`];
  const { year, month } = period;
  const next =
    month === 12 ? `${year + 1}-01-01` : `${year}-${two(month + 1)}-01`;
  return [`${year}-${two(month)}-01`, addDays(next, -1)];
}

export function daysOf(period: Period): string[] {
  const [first, last] = boundsOf(period);
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}

export function yearsOf(period: Period): number[] {
  return [...new Set(boundsOf(period).map(yearOf))];
}

export function step(period: Period, by: 1 | -1): Period {
  if (period.view === 'week')
    return { ...period, end: addDays(period.end, by * 7) };
  if (period.view === 'year') return { ...period, year: period.year + by };
  const count = period.year * 12 + period.month - 1 + by;
  return {
    ...period,
    year: Math.floor(count / 12),
    month: (count % 12) + 1,
  };
}

/** 지난 날은 이만큼 전까지 채울 수 있다 — 서버의 '채울 수 있는 날'과 같다 */
const FILL_DAYS = 7;

/**
 * `first`(기록을 시작한 달)부터 오늘까지만 넘긴다. 이번 달에 시작했어도 채울 수 있는 날이
 * 지난달에 있으면 거기까지는 넘긴다.
 */
export function canStep(
  period: Period,
  by: 1 | -1,
  today: string,
  first?: { year: number; month: number },
): boolean {
  const [from, to] = boundsOf(step(period, by));
  if (by > 0) return from <= today;
  if (!first) return false;
  const start = `${first.year}-${two(first.month)}-01`;
  const fillable = addDays(today, -FILL_DAYS);
  return to >= (start < fillable ? start : fillable);
}

/** 올해가 아니면 해를 앞에 적는다 */
export function titleOf(period: Period, today: string): string {
  if (period.view === 'year') return `${period.year}년`;
  const [from, to] = boundsOf(period);
  const year = yearOf(to) === yearOf(today) ? '' : `${yearOf(from)}년 `;
  if (period.view === 'month') return `${year}${period.month}월`;
  const end = Number(to.slice(8));
  return (
    `${year}${monthOf(from)}월 ${Number(from.slice(8))}일 – ` +
    (monthOf(from) === monthOf(to) ? `${end}일` : `${monthOf(to)}월 ${end}일`)
  );
}

export function countLabel(
  period: Period,
  count: number,
  today: string,
): string {
  if (!count) return '이때 남긴 기록이 없어요';
  const [from, to] = boundsOf(period);
  const now = from <= today && today <= to;
  const when =
    period.view === 'week'
      ? now
        ? '이번 주에'
        : '이 주에'
      : period.view === 'month'
        ? now
          ? '이번 달에'
          : `${period.month}월에`
        : now
          ? '올해'
          : `${period.year}년에`;
  return `${when} ${count}일 읽었어요`;
}
