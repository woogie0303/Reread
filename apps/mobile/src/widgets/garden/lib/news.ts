import type { Garden } from '@/entities/garden/model/types';
import { daysApart } from '@/shared/lib/date';

/** 마지막으로 읽은 날부터 이만큼 지나면 새싹이 잔다 — 월요일에 읽었으면 목요일 */
const REST = 3;

/** 이 기기에서 마지막으로 본 마당 */
export type SeenGarden = {
  readDays: number;
  lastReadOn: string | null;
  /** 열려 있던 물건 */
  open: string[];
  /** 아직 놓지 않은 집 */
  houses: number;
};

export const seenOf = (garden: Garden): SeenGarden => ({
  readDays: garden.readDays,
  lastReadOn: garden.lastReadOn ?? null,
  open: garden.shop.filter((item) => item.unlocked).map((item) => item.kind),
  houses: garden.houses.length,
});

export const isAsleep = (last: string | null | undefined, today: string) =>
  Boolean(last) && daysApart(last as string, today) >= REST;

export type News = { text: string; fresh: string[] };

/**
 * 지난번에 본 뒤로 생긴 일을 새싹이 한마디로 말한다. 여럿이면 드문 것 하나만 —
 * 집, 새로 열린 물건, 오랜만에 읽은 날, 씨앗.
 */
export function newsOf(seen: SeenGarden | null, garden: Garden): News | null {
  if (!seen)
    return garden.seeds > 0
      ? { text: `씨앗 ${garden.seeds}개로 마당을 꾸며 보세요`, fresh: [] }
      : null;
  const now = seenOf(garden);
  const fresh = now.open.filter((kind) => !seen.open.includes(kind));
  const days = now.readDays - seen.readDays;
  if (now.houses > seen.houses)
    return { text: '다 읽었네요! 집을 받았어요', fresh };
  if (fresh.length)
    return { text: `새 물건 ${fresh.length}개가 열렸어요`, fresh };
  if (days <= 0 || garden.seeds === 0) return null;
  if (
    now.lastReadOn === garden.today &&
    isAsleep(seen.lastReadOn, garden.today)
  )
    return { text: '다시 만나서 반가워요', fresh };
  return {
    text: days === 1 ? '씨앗을 하나 받았어요' : '씨앗을 받았어요',
    fresh,
  };
}
