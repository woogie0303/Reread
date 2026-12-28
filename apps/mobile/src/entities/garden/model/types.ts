/** 1마다 90도 */
export type Turn = 0 | 1 | 2 | 3;

/** 뒤쪽 모서리가 (0, 0)이고 땅은 x와 z가 커지는 쪽으로 넓어진다 */
export type Spot = { x: number; z: number; turn: Turn };

/** 다 읽은 책과 그 책의 몇 번째 완독인지(0부터) */
export type FinishedRead = { bookId: string; read: number };

export type GardenItem = Spot & {
  id: string;
  kind: string;
  placedOn: string;
  /** 집만 있다. 책을 지운 집에는 없다 */
  book?: FinishedRead;
};

/** 서버의 마당. 규칙(값, 여는 날, 땅의 크기)은 모두 서버가 정하고 앱은 셈하지 않는다. */
export type Garden = {
  today: string;
  /** 남은 씨앗 */
  seeds: number;
  /** 지금까지 읽은 날 — 물건이 열리는 기준 */
  readDays: number;
  /** 마지막으로 읽은 날 */
  lastReadOn?: string | null;
  /** 오늘 몫을 썼는지 */
  placedToday: boolean;
  /** 땅의 한 변 */
  size: number;
  shelf: Spot;
  items: GardenItem[];
  shop: { kind: string; price: number; unlockAt: number; unlocked: boolean }[];
  /** 다 읽었는데 아직 놓지 않은 집 */
  houses: (FinishedRead & { price: number })[];
};

/** 409의 까닭. 모르는 까닭이 와도 서버의 말(`message`)을 그대로 보인다 */
export type GardenRefusal = {
  message: string;
  reason: string;
  garden?: Garden;
};
