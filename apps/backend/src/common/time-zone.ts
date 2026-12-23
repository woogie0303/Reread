import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** 앱이 시간대를 보내지 않으면(1.0.2까지) 쓰는 값 */
export const DEFAULT_TIME_ZONE = 'Asia/Seoul';

/** 'YYYY-MM-DD' — 독자가 사는 곳의 달력에 적힌 하루. 시각이 아니라 이름이다. */
export type Day = string;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** 모르는 시간대면 없다 — 만드는 값이 비싸서 한 번 만든 것은 들고 있는다 */
function formatterFor(zone: string): Intl.DateTimeFormat | undefined {
  const known = formatters.get(zone);
  if (known) return known;
  try {
    const made = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatters.set(zone, made);
    return made;
  } catch {
    return undefined;
  }
}

/**
 * `X-Time-Zone`에 적힌 시간대. 없거나 모르는 이름이면 기본값이다 — 헤더 하나가 틀렸다고
 * 책을 읽은 기록까지 막지 않는다.
 */
export function resolveTimeZone(raw: unknown): string {
  const zone = typeof raw === 'string' ? raw.trim() : '';
  return zone && formatterFor(zone) ? zone : DEFAULT_TIME_ZONE;
}

/** 이 요청을 보낸 독자의 시간대 */
export const TimeZone = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    resolveTimeZone(
      context.switchToHttp().getRequest<Request>().headers['x-time-zone'],
    ),
);

/** 그 순간이 그 시간대에서 며칠인지 */
export function dayIn(at: Date, zone: string): Day {
  const formatter = formatterFor(zone) ?? formatterFor(DEFAULT_TIME_ZONE)!;
  const parts = Object.fromEntries(
    formatter.formatToParts(at).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addDays(day: Day, amount: number): Day {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + amount);
  return at.toISOString().slice(0, 10);
}

/** `from`에서 `to`까지 며칠인지 — `to`가 앞서면 음수다 */
export function daysFrom(from: Day, to: Day): number {
  return (
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
    86_400_000
  );
}
