import type { Day } from '../common/time-zone';

export type ShopItem = {
  /** 앱이 그림을 고르는 이름. **한 번 내보낸 이름은 다른 물건에 다시 쓰지 않는다.** */
  kind: string;
  /** 씨앗 몇 개인지 */
  price: number;
  /** 지금까지 읽은 날이 모두 며칠이면 열리는지 — 0이면 처음부터 */
  unlockAt: number;
};

/**
 * 뒤쪽 모서리가 (0, 0)이고 음수가 없다. 땅은 x와 z가 커지는 쪽으로만 넓어져서 놓은 것과
 * 책장이 제자리에 있다. 화면을 돌려 보는 것은 앱의 일이고 자리는 그대로다.
 */
export type Cell = { x: number; z: number };

/** 놓인 방향. 1마다 90도다. */
export type Turn = 0 | 1 | 2 | 3;

/** 놓인 자리와 방향 */
export type Spot = Cell & { turn: Turn };

export type GardenRules = {
  /** 하루에 놓을 수 있는 수. null이면 씨앗이 있는 만큼 놓는다. */
  perDay: number | null;
  /**
   * 이날부터 읽은 날이 씨앗이 되고, 이날부터 다 읽은 책이 집이 된다. null이면 전부.
   * 물건이 열리는 기준(`unlockAt`)에는 이보다 앞선 날도 모두 센다.
   */
  seedsFrom: Day | null;
  /** 집이 '하루에 하나'에 드는지, 씨앗이 몇 개인지 */
  house: { usesDay: boolean; price: number };
  shop: readonly ShopItem[];
  /**
   * 책장의 처음 자리. 두 칸을 차지하고, 어느 칸인지는 `shelfCells`가 정한다. 옮기지 않은
   * 독자는 저장한 자리가 없어서 **내보낸 뒤 바꾸면 이미 놓은 물건과 겹친다.**
   */
  shelf: Spot;
  /** 한 변이 `start`칸에서 시작해, `growAt`만큼 차면 한 칸씩 `max`까지 넓어진다 */
  land: { start: number; growAt: number; max: number };
};

/** Nest가 규칙을 넣어 주는 자리 — 시험에서 다른 규칙으로 바꿔 본다 */
export const GARDEN_RULES = Symbol('GARDEN_RULES');

/** 마당 상점의 규칙은 여기서만 정한다. 앱에는 `GET /garden`으로 간다. */
export const gardenRules: GardenRules = {
  perDay: 1,
  /** 상점이 나오는 날의 이레 전. 내는 날이 정해지면 맞춘다. */
  seedsFrom: '2026-12-17',
  house: { usesDay: false, price: 0 },

  /** 2026-12-24에 확정한 시안의 값 */
  shop: [
    { kind: 'flowers1', price: 1, unlockAt: 0 }, // 꽃밭
    { kind: 'tree1', price: 1, unlockAt: 0 }, // 나무
    { kind: 'stones', price: 1, unlockAt: 0 }, // 돌길
    { kind: 'tuft', price: 1, unlockAt: 0 }, // 들풀
    { kind: 'flowers2', price: 1, unlockAt: 3 }, // 라일락
    { kind: 'tree3', price: 1, unlockAt: 3 }, // 전나무
    { kind: 'lamp', price: 1, unlockAt: 7 }, // 등불
    { kind: 'fence', price: 1, unlockAt: 7 }, // 울타리
    { kind: 'bench', price: 1, unlockAt: 14 }, // 벤치
    { kind: 'books', price: 1, unlockAt: 14 }, // 책 더미
    { kind: 'tree2', price: 1, unlockAt: 30 }, // 열매나무
    { kind: 'pond', price: 1, unlockAt: 30 }, // 연못
  ],
  shelf: { x: 2, z: 0, turn: 0 },
  land: { start: 5, growAt: 0.5, max: 12 },
};
