/**
 * 날짜를 사람이 말하듯 옮긴다. 서버는 언제나 시각만 주고, 그걸 '어제'라고
 * 부를지 '8월 20일'이라고 부를지는 화면이 정한다.
 */
export function savedLabel(iso: string | Date): string {
  const date = new Date(iso);
  const days = daysAgo(date);

  if (days <= 0) return '오늘';
  if (days === 1) return '어제';
  if (days < 7) return `${days}일 전`;
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

/** 처음과 마지막 사이 — 이 간격이 제품의 요지다 */
export function gapLabel(days: number): string {
  if (days < 1) return '같은 날';
  if (days < 30) return `${days}일 만에`;
  return `${Math.round(days / 30)}개월 만에`;
}

/** 처음과 다시를 가르는 때 — 올해면 '9월에', 지난해면 '2025년 9월에' */
export function monthLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const month = `${date.getMonth() + 1}월에`;
  return date.getFullYear() === now.getFullYear()
    ? month
    : `${date.getFullYear()}년 ${month}`;
}

export function daysAgo(date: Date, now = new Date()): number {
  const a = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const b = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function daysBetween(from: string | Date, to: string | Date): number {
  return Math.round(
    (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000,
  );
}

/**
 * 스레드의 시각 — '방금', '3분', '4시간', 그 뒤로는 담은 날처럼(`savedLabel`).
 * 생각을 단 직후에 '오늘'이라고만 적히면 방금 쓴 건지 아침에 쓴 건지 모른다.
 */
export function agoLabel(date: string | Date, now = new Date()): string {
  const minutes = Math.floor(
    (now.getTime() - new Date(date).getTime()) / 60_000,
  );
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간`;
  return savedLabel(date);
}

/** 이 기기의 날짜를 서버가 쓰는 꼴('YYYY-MM-DD')로 */
export function dayKey(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}

/** 이 기기의 다음 0시까지 남은 시간(ms) */
export function msToTomorrow(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** 'YYYY-MM-DD' 두 날 사이의 날수 */
export function daysApart(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** 'YYYY-MM-DD'에서 며칠 뒤(음수면 앞) */
export function addDays(day: string, count: number): string {
  return new Date(Date.parse(day) + count * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/**
 * 'YYYY-MM-DD'를 이 기기의 그날 0시로. `new Date('2026-12-22')`는 UTC 0시라, 미국에서는
 * 하루 전날이 된다.
 */
export function dateOfDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/** 'YYYY-MM-DD'의 요일 — '토' */
export function weekdayOf(day: string): string {
  return '일월화수목금토'[dateOfDay(day).getDay()];
}

/** '12월 19일 (토)' */
export function dayLabel(day: string): string {
  const [, month, date] = day.split('-').map(Number);
  return `${month}월 ${date}일 (${weekdayOf(day)})`;
}
