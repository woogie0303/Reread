import { clearHomeWidget } from '@/shared/home-widget/home-widget';
import { clearDevice } from '@/shared/lib/device-store';

/** 새싹이 묻는 이레치 계획 */
export const ASK_PLAN_KEY = 'ask.plan';
/** 마지막으로 본 마당 */
export const SEEN_GARDEN_KEY = 'garden.seen';

const forgets = new Set<() => void>();

/** 기기에 적어 둔 것을 메모리에도 들고 있는 쪽이, 지울 때 함께 비우려고 단다 */
export function onReaderCleared(forget: () => void): void {
  forgets.add(forget);
}

/** 로그아웃·계정 삭제·끊긴 로그인 — 다음에 들어온 독자의 것이 아니다 */
export async function clearReaderDevice(): Promise<void> {
  forgets.forEach((forget) => forget());
  await Promise.all([
    clearHomeWidget(),
    ...[ASK_PLAN_KEY, SEEN_GARDEN_KEY].map(clearDevice),
  ]);
}
