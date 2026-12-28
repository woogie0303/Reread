import type { Garden } from '../model/types';

/** 지금 하나 놓을 수 없는 까닭. 놓을 수 있으면 빈 말 */
export function whyNotNow(garden: Garden, price: number): string {
  if (garden.placedToday) return '오늘은 하나 놓았어요. 내일 또 놓을 수 있어요';
  if (garden.seeds >= price) return '';
  return garden.lastReadOn === garden.today
    ? '씨앗을 다 썼어요. 다음에 읽은 날 또 받아요'
    : '오늘 읽으면 씨앗을 하나 받아요';
}

/** 아직 열리지 않은 물건이 언제 열리는지 */
export const untilOpen = (garden: Garden, unlockAt: number) =>
  `읽은 날이 ${unlockAt - garden.readDays}일 더 쌓이면 열려요`;
