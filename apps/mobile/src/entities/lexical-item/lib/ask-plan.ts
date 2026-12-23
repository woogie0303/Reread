import { addDays, daysApart } from '@/shared/lib/date';

/** 앞으로 며칠치를 정해 두는가. 복습 알림도 이만큼 예약한다. */
export const PLAN_DAYS = 7;
/** 같은 표현은 이만큼 지나야 다시 묻는다 — 월요일에 물었으면 목요일부터 */
const REST = 3;
/** 언제 물었는지를 기억하는 표현의 수. 하루에 하나라 두 달치이고, 키체인 한 칸(2KB)에 든다. */
const REMEMBER = 60;

/** 날은 모두 'YYYY-MM-DD' */
export type AskPlan = {
  /** 누구의 계획인지 — 계정이 바뀌면 새로 짠다 */
  reader: string;
  /** 오늘부터 이레. 물을 것이 없는 날에는 `item`이 없다. */
  days: { day: string; item?: string }[];
  /** 표현(`shortId`)마다 마지막으로 물은 날 */
  asked: Record<string, string>;
  /** 마지막으로 그날의 물음을 본 날 */
  seen?: string;
  /** 이 계획대로 알림을 예약해 두었는지 — 앱을 열지 않은 날에도 물은 것이 된다 */
  reminded?: boolean;
};

export type Askable = {
  id: string;
  term: string;
  status: string;
  met: number;
  gapDays?: number;
  /** 처음 담은 날 */
  savedOn: string;
};

/** 24자 가운데 뒤 8자 — 한 독자의 표현끼리는 겹치지 않는다 */
const shortId = (id: string) => id.slice(-8);

/**
 * 새싹의 물음, '오늘 다시 볼 문장' 카드, 복습 알림이 함께 쓰는 이레치 계획을 짠다.
 *
 * 하루에 표현 하나. 묻지 않은 지 가장 오래된 것부터이고(안 물은 것이 먼저), 같으면 오랜만에
 * 다시 만난 것이 먼저다. 그날 담은 표현은 방금 본 것이라 묻지 않는다. 물을 것이 없는 날은
 * 비워 둔다. 오늘 것은 한번 묻거나 알림으로 나가면 그 표현을 지우기 전까지 바뀌지 않는다.
 */
export function planAsks(
  items: Askable[],
  before: AskPlan | null,
  reader: string,
  today: string,
): AskPlan {
  const mine = before?.reader === reader ? before : null;
  const pool = items.filter((item) => item.status === '헷갈려요');

  const asked = { ...mine?.asked };
  if (mine?.reminded)
    for (const { day, item } of mine.days)
      if (item && day < today) asked[shortId(item)] = day;

  /**
   * 앞서 짜 둔 오늘 것은 이미 물었거나 알림으로 나갔을 때만 그대로 둔다. 그사이 앱을 열지
   * 않았으면 앞의 날들을 묻지 않았으니, 그때 짠 차례를 따르면 안 물은 표현을 건너뛴다.
   */
  const planned = mine?.days.find((row) => row.day === today)?.item;
  const kept =
    planned && (mine?.reminded || asked[shortId(planned)] === today)
      ? planned
      : undefined;
  /** 앞으로 며칠을 짜는 동안만 물은 것으로 친다 — 아직 묻지 않은 날을 적어 두면 안 된다 */
  const ahead = { ...asked };
  const pick = (day: string) =>
    pool
      .filter((item) => {
        const last = ahead[shortId(item.id)];
        return item.savedOn < day && (!last || daysApart(last, day) >= REST);
      })
      .sort((a, b) => {
        const [x, y] = [ahead[shortId(a.id)] ?? '', ahead[shortId(b.id)] ?? ''];
        return (
          (x < y ? -1 : x > y ? 1 : 0) ||
          (b.gapDays ?? 0) - (a.gapDays ?? 0) ||
          b.met - a.met ||
          a.term.localeCompare(b.term)
        );
      })[0]?.id;

  const days = Array.from({ length: PLAN_DAYS }, (_, i) => {
    const day = addDays(today, i);
    const item =
      i === 0 && pool.some(({ id }) => id === kept) ? kept : pick(day);
    if (item) {
      ahead[shortId(item)] = day;
      if (i === 0) asked[shortId(item)] = day;
    }
    return item ? { day, item } : { day };
  });

  return {
    reader,
    days,
    asked: Object.fromEntries(
      Object.entries(asked)
        .sort(([, a], [, b]) => (a < b ? 1 : a > b ? -1 : 0))
        .slice(0, REMEMBER),
    ),
    seen: mine?.seen,
    reminded: mine?.reminded,
  };
}
