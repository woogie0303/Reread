import { Types } from 'mongoose';
import {
  canMove,
  canMoveShelf,
  HOUSE,
  moveIn,
  plan,
  readsWithPages,
  sizeOf,
  unspentDays,
  type Wish,
} from './garden.plan';
import { gardenRules, type GardenRules, type Spot } from './garden.rules';
import type { GardenItem } from './garden.schema';

const rules: GardenRules = {
  ...gardenRules,
  perDay: 1,
  seedsFrom: null,
  house: { usesDay: false, price: 0 },
  shop: [
    { kind: 'tree', price: 1, unlockAt: 0 },
    { kind: 'bench', price: 3, unlockAt: 5 },
  ],
  shelf: { x: 0, z: 3, turn: 0 },
};
const { shelf } = rules;
const days = (count: number) =>
  Array.from(
    { length: count },
    (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`,
  );
const item = (id: string, x: number, z: number, extra = {}): GardenItem => ({
  id,
  kind: 'tree',
  x,
  z,
  turn: 0,
  placedOn: '2027-01-01',
  paidWith: [],
  ...extra,
});
const wish = (extra: Partial<Wish> = {}): Wish => ({
  id: 'new',
  kind: 'tree',
  price: 1,
  x: 1,
  z: 0,
  turn: 0,
  ...extra,
});
const garden = (extra = {}) => ({
  items: [],
  shelf,
  readDays: days(3),
  houses: [],
  today: '2027-02-01',
  ...extra,
});

describe('마당의 계산', () => {
  it('안 쓴 읽은 날을 오래된 것부터 쓴다', () => {
    const items = [item('a', 1, 1, { paidWith: ['2027-01-01'] })];
    expect(plan(rules, garden({ items }), wish())).toMatchObject({
      paidWith: ['2027-01-02'],
      placedOn: '2027-02-01',
    });
  });

  it('값이 셋이면 읽은 날 셋을 쓰고, 값을 바꿔도 놓은 것은 그대로다', () => {
    const made = plan(
      rules,
      garden({ readDays: days(5) }),
      wish({ kind: 'bench', price: 3 }),
    ) as GardenItem;
    expect(made.paidWith).toHaveLength(3);
    expect(unspentDays(rules, days(5), [made])).toHaveLength(2);
  });

  it.each([
    ['열리지 않은 물건', { kind: 'bench', price: 3 }, {}, 'locked'],
    ['바뀐 값', { price: 2 }, {}, 'price-changed'],
    ['씨앗이 없음', {}, { readDays: [] }, 'no-seed'],
    ['책장의 왼쪽 칸', { x: 0, z: 3 }, {}, 'taken'],
    ['책장의 오른쪽 칸', { x: 1, z: 3 }, {}, 'taken'],
    ['마당 밖', { x: 99, z: 0 }, {}, 'taken'],
    ['다른 물건의 칸', {}, { items: [item('a', 1, 0)] }, 'taken'],
    [
      '오늘 이미 놓음',
      {},
      { items: [item('a', 1, 1, { placedOn: '2027-02-01' })] },
      'placed-today',
    ],
    [
      '다 읽지 않은 책',
      {
        kind: 'house',
        price: 0,
        book: { bookId: new Types.ObjectId(), read: 0 },
      },
      {},
      'no-house',
    ],
  ])('%s은 놓지 못한다', (_name, asked, now, reason) => {
    expect(plan(rules, garden(now), wish(asked))).toBe(reason);
  });

  describe('규칙을 바꾸면', () => {
    const today = [item('a', 1, 1, { placedOn: '2027-02-01' })];
    const book = { bookId: new Types.ObjectId(), read: 0 };
    const house = wish({ kind: 'house', price: 0, book });

    it('하루에 여러 개를 놓을 수 있다', () => {
      const loose = { ...rules, perDay: null };
      expect(plan(loose, garden({ items: today }), wish())).toMatchObject({
        id: 'new',
      });
    });

    it('정한 날부터의 읽은 날만 씨앗이 되고, 여는 기준에는 모두 든다', () => {
      const since = { ...rules, seedsFrom: '2027-01-05' };
      expect(unspentDays(since, days(6), [])).toEqual([
        '2027-01-05',
        '2027-01-06',
      ]);
      expect(
        plan(
          since,
          garden({ readDays: days(6) }),
          wish({ kind: 'bench', price: 3 }),
        ),
      ).toBe('no-seed');
    });

    it('집을 그날의 하나로 치거나 씨앗을 받을 수 있다', () => {
      const now = garden({ items: today, houses: [book] });
      expect(plan(rules, now, house)).toMatchObject({ book, paidWith: [] });
      const counted = { ...rules, house: { usesDay: true, price: 0 } };
      expect(plan(counted, now, house)).toBe('placed-today');
      const paid = { ...rules, house: { usesDay: false, price: 2 } };
      expect(plan(paid, now, house)).toBe('price-changed');
      expect(plan(paid, now, { ...house, price: 2 })).toMatchObject({
        paidWith: ['2027-01-01', '2027-01-02'],
      });
    });

    it('마당의 크기를 줄여도 놓은 것은 안에 남는다', () => {
      const small = { ...rules, land: { start: 2, growAt: 1, max: 3 } };
      expect(sizeOf(small, { items: [item('a', 6, 2)], shelf })).toBe(7);
    });
  });

  it('땅은 5칸에서 시작해 절반쯤 차면 한 칸씩 12칸까지 넓어지고, 다 차면 더 넓어진다', () => {
    const sizeAt = (count: number) =>
      sizeOf(gardenRules, {
        items: Array.from({ length: count }, (_, i) => item(String(i), 0, 0)),
        shelf: gardenRules.shelf,
      });
    const grows = Array.from({ length: 200 }, (_, i) => i + 1).filter(
      (count) => sizeAt(count) > sizeAt(count - 1),
    );
    expect(sizeAt(0)).toBe(5);
    expect(grows).toEqual([11, 17, 23, 31, 39, 49, 59, 142, 167, 194]);
    expect(sizeAt(141)).toBe(12);
    expect(sizeAt(142)).toBe(13);
  });

  it('상점의 물건은 이름이 겹치지 않고 집과도 다르다', () => {
    const kinds = gardenRules.shop.map(({ kind }) => kind);
    expect(new Set([...kinds, HOUSE]).size).toBe(13);
  });

  describe('옮기기', () => {
    const items = [item('a', 1, 0), item('b', 2, 2)];

    it.each([
      ['빈 칸', { x: 4, z: 4 }, true],
      ['제자리에서 돌리기', { x: 1, z: 0 }, true],
      ['다른 물건의 칸', { x: 2, z: 2 }, false],
      ['책장 칸', { x: 1, z: 3 }, false],
      ['땅 밖', { x: 5, z: 0 }, false],
      ['모서리 너머', { x: -1, z: 0 }, false],
    ])('%s', (_name, to, can) => {
      expect(canMove(rules, { items, shelf }, 'a', to)).toBe(can);
    });
  });

  describe('책장 옮기기', () => {
    const items = [item('a', 1, 0), item('b', 2, 2)];

    it.each([
      ['빈 두 칸', { x: 3, z: 1, turn: 0 }, true],
      ['돌리면 z 쪽으로 선다', { x: 4, z: 3, turn: 1 }, true],
      ['지금 자리와 한 칸 겹치게', { x: 1, z: 3, turn: 0 }, true],
      ['한 칸에 물건이 있음', { x: 0, z: 0, turn: 0 }, false],
      ['돌린 쪽에 물건이 있음', { x: 2, z: 1, turn: 3 }, false],
      ['한 칸이 땅 밖', { x: 4, z: 0, turn: 2 }, false],
      ['돌린 쪽이 땅 밖', { x: 0, z: 4, turn: 1 }, false],
    ])('%s', (_name, to, can) => {
      expect(canMoveShelf(rules, { items, shelf }, to as Spot)).toBe(can);
    });
  });

  describe('들이기', () => {
    it('빈 칸이면 제자리, 겹치면 가까운 빈 칸이고 두 번 해도 같다', () => {
      const mine = [item('a', 1, 0)];
      const theirs = [item('b', 1, 0, { turn: 3 }), item('c', 2, 1)];
      const moved = moveIn(rules, { items: mine, shelf }, theirs);
      expect(moved.map(({ id }) => id)).toEqual(['b', 'c']);
      expect(moved[1]).toMatchObject({ x: 2, z: 1 });
      const { x, z, turn } = moved[0];
      expect(turn).toBe(3);
      expect(Math.hypot(x - 1, z)).toBe(1);
      expect(
        moveIn(rules, { items: [...mine, ...moved], shelf }, theirs),
      ).toEqual([]);
    });

    it('빈 칸이 모자라면 땅을 넓혀서라도 모두 들인다', () => {
      const tight = { ...rules, land: { start: 3, growAt: 1, max: 3 } };
      const corner: Spot = { x: 0, z: 0, turn: 0 };
      const full = (name: string) =>
        [0, 1, 2].flatMap((x) =>
          [0, 1, 2]
            .filter((z) => z || x === 2)
            .map((z) => item(`${name}${x}${z}`, x, z)),
        );
      const all = [
        ...full('a'),
        ...moveIn(tight, { items: full('a'), shelf: corner }, full('b')),
      ];
      expect(all).toHaveLength(14);
      expect(new Set(all.map(({ x, z }) => `${x},${z}`)).size).toBe(14);
    });
  });

  describe('쪽수를 적으며 읽은 완독', () => {
    const SEOUL = 'Asia/Seoul';
    const LA = 'America/Los_Angeles';
    const zones = [SEOUL, LA, 'Europe/London', 'Pacific/Auckland'];
    const seoul = (time: string) => new Date(`${time}:00+09:00`);
    /** 서울에서 적은 하루 */
    const wrote = (time: string) => ({
      day: time.slice(0, 10),
      at: seoul(time),
    });

    it.each(zones)('서울 아침에 적고 바로 다 읽어도 %s에서 보인다', (zone) => {
      const pages = [wrote('2026-12-24T08:00')];
      expect(readsWithPages([seoul('2026-12-24T08:01')], pages, zone)).toEqual([
        0,
      ]);
    });

    /** 오클랜드에서는 두 시각이 한날이라 1이 잠시 안 보인다. 늘어나는 것보다 낫다. */
    it.each(zones.slice(0, 3))('다시 읽은 것도 %s에서 그대로다', (zone) => {
      const ends = [seoul('2026-12-23T20:00'), seoul('2026-12-24T08:01')];
      const pages = [wrote('2026-12-23T19:00'), wrote('2026-12-24T08:00')];
      expect(readsWithPages(ends, pages, zone)).toEqual([0, 1]);
    });

    it('로스앤젤레스에서 다시 읽고 서울로 와도 그대로다', () => {
      const ends = ['2026-12-11T04:00Z', '2026-12-11T18:00Z'];
      const pages = [
        { day: '2026-12-10', at: new Date('2026-12-11T03:00Z') },
        { day: '2026-12-11', at: new Date('2026-12-11T17:00Z') },
      ];
      for (const zone of [LA, SEOUL]) {
        expect(
          readsWithPages(
            ends.map((end) => new Date(end)),
            pages,
            zone,
          ),
        ).toEqual([0, 1]);
      }
    });

    it.each(zones)(
      '읽지 않고 다시 읽기와 다 읽음만 누르면 %s에서도 늘지 않는다',
      (zone) => {
        const pages = [wrote('2026-12-22T08:00'), wrote('2026-12-23T08:00')];
        const ends = [
          seoul('2026-12-23T20:00'),
          seoul('2026-12-24T08:00'),
          seoul('2026-12-25T23:00'),
        ];
        expect(readsWithPages(ends, pages, zone)).toEqual([0]);
        expect(readsWithPages(ends, [], zone)).toEqual([]);
      },
    );

    it('다 읽은 뒤 쪽수를 고쳐 기록이 새로 적혀도 사라지거나 늘지 않는다', () => {
      const ends = [seoul('2026-12-23T08:05')];
      const pages = [wrote('2026-12-23T21:00')];
      expect(readsWithPages(ends, pages, SEOUL)).toEqual([0]);
      /** 고친 뒤 읽지 않고 한 번 더 끝낸 것 */
      ends.push(seoul('2026-12-23T22:00'));
      expect(readsWithPages(ends, pages, SEOUL)).toEqual([0]);
    });

    it('시각이 없는 옛 기록은 날짜로 센다', () => {
      const ends = [seoul('2026-12-23T08:05'), seoul('2026-12-25T08:00')];
      const pages = [{ day: '2026-12-23' }];
      for (const zone of zones) {
        expect(readsWithPages(ends.slice(0, 1), pages, zone)).toEqual([0]);
      }
      expect(readsWithPages(ends, pages, SEOUL)).toEqual([0]);
      pages.push({ day: '2026-12-25' });
      expect(readsWithPages(ends, pages, SEOUL)).toEqual([0, 1]);
    });
  });
});
