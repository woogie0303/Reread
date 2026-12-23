import type { ItemSummary } from '@/entities/lexical-item/api/item.api';
import type { AskPlan } from '@/entities/lexical-item/lib/ask-plan';
import { dateOfDay } from '@/shared/lib/date';
import type { ReminderTime } from '@/shared/notifications/reminder';

export type PlannedReminder = {
  at: Date;
  title: string;
  body: string;
  itemId: string;
};

/**
 * 복습 알림을 짠다 — 하루에 하나, 이레치.
 *
 * 서버가 보내는 푸시가 아니라 **기기에 미리 예약해 두는 로컬 알림**이다. 반복 알림은
 * 글이 고정이라 '오늘 다시 볼 표현'을 말해줄 수 없어서, 날마다 다른 표현을 담아
 * 이레치를 예약하고 앱을 열 때마다 다시 짠다. 그래서 이레 넘게 앱을 안 열면 알림도
 * 끊긴다 — 쉬는 독자에게 계속 말을 거는 일이 이 앱이 원하는 일은 아니다.
 *
 * 무엇을 물을지는 여기서 고르지 않는다. 홈의 새싹이 그날 묻는 것과 같은 계획(`planAsks`)을
 * 따르고, 물을 것이 없는 날에는 알림도 없다.
 */
export function planReminders(
  plan: AskPlan,
  items: ItemSummary[],
  time: ReminderTime,
  now: Date = new Date(),
): PlannedReminder[] {
  return plan.days.flatMap(({ day, item: id }) => {
    const item = items.find((one) => one.id === id);
    const at = dateOfDay(day);
    at.setHours(time.hour, time.minute, 0, 0);
    /** 오늘 그 시각이 지났으면(1분 여유) 오늘 것은 보내지 않는다 */
    if (!item || at.getTime() <= now.getTime() + 60_000) return [];
    return [
      {
        at,
        title: '오늘 다시 볼 표현',
        body: item.latest?.bookTitle
          ? `「${item.latest.bookTitle}」에서 만난 “${item.term}”, 기억나요?`
          : `“${item.term}”, 기억나요?`,
        itemId: item.id,
      },
    ];
  });
}
