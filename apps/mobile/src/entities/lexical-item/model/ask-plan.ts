import { useSyncExternalStore } from 'react';

import { dayKey } from '@/shared/lib/date';
import { readDevice, writeDevice } from '@/shared/lib/device-store';
import { useToday } from '@/shared/lib/use-today';
import { ASK_PLAN_KEY, onReaderCleared } from '@/shared/session/device-keys';
import { useGetItems, type ItemSummary } from '../api/item.queries';
import { planAsks, type AskPlan } from '../lib/ask-plan';

/** 홈의 새싹, '오늘 다시 볼 문장' 카드, 복습 알림이 함께 보는 계획 하나. 이 기기에만 있다. */
let plan: AskPlan | null = null;
/** 계획을 읽기 전에 알림으로 연 표현과 그날 */
let seenEarly: { day: string; item: string } | undefined;
const listeners = new Set<() => void>();
/** 비운 횟수 — 그사이 돌던 `syncAskPlan`이 앞 독자의 계획을 다시 적지 않게 한다 */
let cleared = 0;
onReaderCleared(() => {
  cleared += 1;
  plan = null;
  seenEarly = undefined;
  listeners.forEach((listener) => listener());
});

function keep(next: AskPlan) {
  plan = next;
  listeners.forEach((listener) => listener());
  void writeDevice(ASK_PLAN_KEY, next);
}

/**
 * 표현이 바뀌었거나 날이 바뀌었을 때 다시 짠다. 오늘 물은 것은 그대로 둔다. 짜는 사이에
 * 로그아웃했으면 적지 않고 `null`을 준다.
 */
export async function syncAskPlan(
  items: ItemSummary[],
  reader: string,
): Promise<AskPlan | null> {
  const started = cleared;
  const before =
    plan?.reader === reader ? plan : await readDevice<AskPlan>(ASK_PLAN_KEY);
  if (started !== cleared) return null;
  const next = planAsks(
    items.map((item) => ({ ...item, savedOn: dayKey(new Date(item.savedAt)) })),
    before,
    reader,
    dayKey(),
  );
  const [first] = next.days;
  if (seenEarly?.day === first.day && seenEarly.item === first.item)
    next.seen = first.day;
  keep(next);
  return next;
}

/** 이 계획대로 알림을 예약했는지 — 앱을 열지 않은 날에도 그 표현을 물은 것이 된다 */
export function noteReminded(on: boolean) {
  if (plan && Boolean(plan.reminded) !== on) keep({ ...plan, reminded: on });
}

/**
 * 이 표현을 열어 봤다. 오늘의 물음이면 새싹이 오늘은 먼저 묻지 않는다. 어제 온 알림을 오늘
 * 눌렀으면 오늘의 물음은 다른 표현이라 그대로 남는다.
 */
export function markAskSeen(item: string) {
  const day = dayKey();
  if (!plan) seenEarly = { day, item };
  else if (
    plan.seen !== day &&
    plan.days.some((row) => row.day === day && row.item === item)
  )
    keep({ ...plan, seen: day });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useAskPlan = () => useSyncExternalStore(subscribe, () => plan);

/** 오늘 새싹이 묻는 표현. 물을 것이 없는 날이면 `ask`가 없다. */
export function useTodayAsk() {
  const { data: items } = useGetItems();
  const current = useAskPlan();
  const today = useToday();
  const id = current?.days.find((row) => row.day === today)?.item;
  return {
    ask: items?.find((item) => item.id === id),
    seen: current?.seen === today,
    hasItems: Boolean(items?.length),
    isReady: Boolean(items && current),
  };
}
