import { addDays, dayIn, type Day } from '../common/time-zone';
import type { PagesDay } from '../reading/reading.service';
import type { Cell, GardenRules, Spot } from './garden.rules';
import type { GardenItem } from './garden.schema';

/** 마당의 계산. 몽고도 시계도 모른다. */

export type Refusal =
  | 'placed-today'
  | 'no-seed'
  | 'locked'
  | 'taken'
  | 'price-changed'
  | 'no-house';

export type Wish = Spot & {
  id: string;
  kind: string;
  price: number;
  /** 집일 때만 */
  book?: GardenItem['book'];
};

/** 다 읽은 책으로 놓는 것 — 상점에서 고르는 것과 규칙이 다르다 */
export const HOUSE = 'house';

const same = (a: Cell, b: Cell) => a.x === b.x && a.z === b.z;

/** 마당에 서 있는 것 */
export type Layout = { items: readonly GardenItem[]; shelf: Spot };

/** 책장이 차지하는 두 칸. `x`, `z`는 모서리에 가까운 칸이고, 홀수 방향이면 z 쪽으로 선다. */
export function shelfCells({ x, z, turn }: Spot): [Cell, Cell] {
  const next = turn % 2 ? { x, z: z + 1 } : { x: x + 1, z };
  return [{ x, z }, next];
}

/** 찬 칸 모두 */
const filled = ({ items, shelf }: Layout): Cell[] => [
  ...shelfCells(shelf),
  ...items,
];

/** 씨앗으로 쓸 수 있는 날, 오래된 것부터 */
export function unspentDays(
  rules: GardenRules,
  readDays: readonly Day[],
  items: readonly GardenItem[],
): Day[] {
  const spent = new Set(items.flatMap((item) => item.paidWith));
  return readDays.filter(
    (day) => !spent.has(day) && (!rules.seedsFrom || day >= rules.seedsFrom),
  );
}

export function placedToday(
  rules: GardenRules,
  items: readonly GardenItem[],
  today: Day,
): boolean {
  if (rules.perDay === null) return false;
  const counted = items.filter(
    (item) =>
      item.placedOn === today && (rules.house.usesDay || item.kind !== HOUSE),
  );
  return counted.length >= rules.perDay;
}

/** 물건이 이만큼일 때 땅의 한 변. 책장의 두 칸도 찬 것으로 친다. */
function landFor(rules: GardenRules, count: number): number {
  const { start, growAt, max } = rules.land;
  const full = count + 2;
  let size = start;
  while (size < max && full > size * size * growAt) size += 1;
  /** `max`에 닿은 뒤로는 다 찼을 때만 넓힌다 — 씨앗이 있는데 놓을 칸이 없는 날은 없다 */
  while (full >= size * size) size += 1;
  return size;
}

/** 땅의 한 변. 규칙을 줄여도 이미 놓은 것은 땅 안에 남는다. */
export function sizeOf(rules: GardenRules, layout: Layout): number {
  return Math.max(
    landFor(rules, layout.items.length),
    ...filled(layout).map(({ x, z }) => Math.max(x, z) + 1),
  );
}

const isFree = (layout: Layout, cell: Cell) =>
  !filled(layout).some((other) => same(other, cell));

const isInside = (size: number, { x, z }: Cell) =>
  x >= 0 && z >= 0 && x < size && z < size;

/** 이미 놓은 것을 옮기거나 돌릴 수 있는지. 씨앗도 '하루에 하나'도 보지 않는다. */
export function canMove(
  rules: GardenRules,
  layout: Layout,
  id: string,
  to: Cell,
): boolean {
  const items = layout.items.filter((item) => item.id !== id);
  return (
    isInside(sizeOf(rules, layout), to) && isFree({ ...layout, items }, to)
  );
}

/** 책장을 옮기거나 돌릴 수 있는지 — 두 칸이 모두 비어야 한다 */
export function canMoveShelf(
  rules: GardenRules,
  layout: Layout,
  to: Spot,
): boolean {
  const size = sizeOf(rules, layout);
  return shelfCells(to).every(
    (cell) =>
      isInside(size, cell) && !layout.items.some((item) => same(item, cell)),
  );
}

/** 놓을 물건, 또는 놓지 못하는 까닭. `houses`는 아직 집을 놓지 않은 완독들이다. */
export function plan(
  rules: GardenRules,
  garden: Layout & {
    readDays: readonly Day[];
    houses: readonly NonNullable<GardenItem['book']>[];
    today: Day;
  },
  wish: Wish,
): GardenItem | Refusal {
  const { items, readDays, today } = garden;
  const { book } = wish;
  let price = rules.house.price;
  if (book) {
    const mine = garden.houses.some(
      (house) => house.read === book.read && house.bookId.equals(book.bookId),
    );
    if (!mine) return 'no-house';
  } else {
    const item = rules.shop.find(({ kind }) => kind === wish.kind);
    if (!item || readDays.length < item.unlockAt) return 'locked';
    price = item.price;
  }

  const free = book && !rules.house.usesDay;
  if (!free && placedToday(rules, items, today)) return 'placed-today';
  /** 독자가 본 값과 다르면 말없이 더 쓰지 않는다 */
  if (wish.price !== price) return 'price-changed';
  const seeds = unspentDays(rules, readDays, items);
  if (seeds.length < price) return 'no-seed';

  if (!isInside(sizeOf(rules, garden), wish) || !isFree(garden, wish)) {
    return 'taken';
  }
  return {
    id: wish.id,
    kind: wish.kind,
    x: wish.x,
    z: wish.z,
    turn: wish.turn,
    placedOn: today,
    paidWith: seeds.slice(0, price),
    ...(book && { book }),
  };
}

/**
 * 다른 마당의 물건을 들인다. 원래 칸이 비었으면 그대로, 아니면 가장 가까운 빈 칸으로 간다.
 * 하나도 버리지 않고, 이미 들인 것은 건너뛴다 — 끊겼다 다시 해도 같다.
 */
export function moveIn(
  rules: GardenRules,
  { items: mine, shelf }: Layout,
  theirs: readonly GardenItem[],
): GardenItem[] {
  const known = new Set(mine.map(({ id }) => id));
  const fresh = theirs.filter(({ id }) => !known.has(id));
  const all = [...mine];
  const least = landFor(rules, mine.length + fresh.length);
  for (const item of fresh) {
    all.push({
      ...item,
      ...nearestFree(rules, { items: all, shelf }, item, least),
    });
  }
  return all.slice(mine.length);
}

function nearestFree(
  rules: GardenRules,
  layout: Layout,
  from: Cell,
  least: number,
): Cell {
  if (isFree(layout, from)) return { x: from.x, z: from.z };
  const away = (cell: Cell) => Math.hypot(cell.x - from.x, cell.z - from.z);
  /** 빈 칸이 없으면 땅을 한 칸씩 넓힌다 */
  for (let size = Math.max(least, sizeOf(rules, layout)); ; size += 1) {
    let best: Cell | undefined;
    for (let x = 0; x < size; x += 1) {
      for (let z = 0; z < size; z += 1) {
        const cell = { x, z };
        if (best && away(cell) >= away(best)) continue;
        if (isFree(layout, cell)) best = cell;
      }
    }
    if (best) return best;
  }
}

/**
 * 쪽수를 적으며 읽은 완독이 몇 번째들인지. `ends`는 다 읽은 시각들(오래된 것부터), `pages`는
 * 그 책에 쪽수를 적은 날들이다.
 *
 * **완독마다 지난 완독의 다음 날부터 이번 완독의 날까지 쪽수를 적은 날이 있어야 한다.** 안
 * 그러면 '다 읽음'과 '다시 읽기'만 번갈아 눌러 집이 끝없이 생긴다.
 *
 * 쪽수의 날은 적을 때의 시간대로 굳어 있는데 다 읽은 것은 시각이다. 적은 시각이 지금
 * 시간대로 다른 날이면 다른 곳에서 적은 것이라, 날짜 대신 시각으로 견준다. 그래도 가릴 수
 * 없는 드문 경우는 세지 않는다 — 원래 시간대로 돌아오면 다시 보인다.
 */
export function readsWithPages(
  ends: readonly Date[],
  pages: readonly PagesDay[],
  zone: string,
): number[] {
  const endDays = ends.map((end) => dayIn(end, zone));
  const counts = ({ day, at }: PagesDay, read: number): boolean => {
    const elsewhere = !!at && dayIn(at, zone) !== day;
    /** 시각이 없는 기록은 어디서 적었는지 몰라 하루를 봐준다 */
    const lastDay = addDays(endDays[read], at && !elsewhere ? 0 : 1);
    /** 다 읽은 뒤 쪽수를 고치면 기록이 새로 적힌다 — 시각이 늦어도 날짜가 맞으면 센다 */
    const inTime = (at && at <= ends[read]) || day <= lastDay;
    if (read === 0 || !inTime) return inTime;
    return elsewhere ? at > ends[read - 1] : day > endDays[read - 1];
  };
  return ends
    .map((_, read) => read)
    .filter((read) => pages.some((one) => counts(one, read)));
}
