import { randomUUID } from 'node:crypto';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ReaderMergeService } from '../src/auth/reader-merge.service';
import { Book } from '../src/books/book.schema';
import { addDays, dayIn, type Day } from '../src/common/time-zone';
import type { PlaceItemDto } from '../src/garden/dto/garden.dto';
import {
  GARDEN_RULES,
  gardenRules,
  type GardenRules,
} from '../src/garden/garden.rules';
import { Garden } from '../src/garden/garden.schema';
import { GardenService, type GardenView } from '../src/garden/garden.service';
import { AccountDeletionService } from '../src/readers/account-deletion.service';
import { Reader } from '../src/readers/reader.schema';
import { ReadingDay } from '../src/reading/reading-day.schema';
import { logDayOf, ReadingLog } from '../src/reading/reading-log.schema';

/** 실제 몽고로 돈다. 로컬이 아니면 멈추고, 만든 독자의 것만 지운다. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';
process.env.FEATURE_GARDEN = 'true';

const SEOUL = 'Asia/Seoul';
const DAY_MS = 86_400_000;

type Refused = { message: string; reason: string; garden: GardenView };

describe('마당 상점 (e2e)', () => {
  const today = dayIn(new Date(), SEOUL);
  /** 상점의 임시 값이 바뀌어도 시험이 흔들리지 않게 규칙을 따로 둔다 */
  const rules: GardenRules = {
    ...gardenRules,
    perDay: 1,
    seedsFrom: addDays(today, -7),
    house: { usesDay: false, price: 0 },
    shop: [
      { kind: 'tree', price: 1, unlockAt: 0 },
      { kind: 'bench', price: 2, unlockAt: 3 },
    ],
    shelf: { x: 0, z: 3, turn: 0 },
  };
  const normal = { ...rules };

  /** 서버 두 대가 함께 도는 것을 본다 */
  let apps: INestApplication<App>[];
  let readers: Model<Reader>;
  let gardens: Model<Garden>;
  let books: Model<Book>;
  let logs: Model<ReadingLog>;
  let days: Model<ReadingDay>;
  let service: GardenService;
  let merge: ReaderMergeService;
  let readerId: string;
  let token: string;
  const made: string[] = [];

  const start = async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GARDEN_RULES)
      .useValue(rules)
      .compile();
    const app = module.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    return app;
  };

  beforeAll(async () => {
    apps = [await start(), await start()];
    const [app] = apps;
    readers = app.get(getModelToken(Reader.name));
    gardens = app.get(getModelToken(Garden.name));
    books = app.get(getModelToken(Book.name));
    logs = app.get(getModelToken(ReadingLog.name));
    days = app.get(getModelToken(ReadingDay.name));
    service = app.get(GardenService);
    merge = app.get(ReaderMergeService);
    expect(gardens.db.host).toBe('127.0.0.1');
    await Promise.all([gardens.init(), days.init(), logs.init()]);
  });

  const signUp = async (accounts: object[] = []) => {
    const { id }: { id: string } = await readers.create({
      nickname: '시험 독자',
      accounts,
    });
    made.push(id);
    return id;
  };
  const account = () =>
    signUp([{ provider: 'kakao', providerId: `test-${randomUUID()}` }]);

  beforeEach(async () => {
    Object.assign(rules, normal);
    readerId = await signUp();
    token = await apps[0].get(JwtService).signAsync({ sub: readerId });
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    const mine = {
      readerId: { $in: made.map((id) => new Types.ObjectId(id)) },
    };
    for (const model of Object.values(gardens.db.models)) {
      if (model.modelName !== Reader.name) await model.deleteMany(mine);
    }
    await readers.deleteMany({ _id: { $in: made } });
    await Promise.all(apps.map((app) => app.close()));
  });

  const send = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
    on = apps[0],
  ) => {
    const sent = request(on.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${token}`);
    return body ? sent.send(body) : sent;
  };
  const garden = async () => (await send('get', '/garden')).body as GardenView;
  const wish = (extra: Partial<PlaceItemDto> = {}) => ({
    id: randomUUID(),
    kind: 'tree',
    price: 1,
    x: 1,
    z: 0,
    turn: 0 as const,
    ...extra,
  });
  const place = async (body: object, status = 200) => {
    const response = await send('post', '/garden/items', body);
    expect([response.status, response.body]).toEqual([
      status,
      expect.anything(),
    ]);
    return response.body as GardenView & Refused;
  };
  /** 며칠 뒤에 놓는다 */
  const placeLater = (ahead: number, body: PlaceItemDto, who = readerId) =>
    service.place(who, body, SEOUL, new Date(Date.now() + ahead * DAY_MS));
  const read = (day: Day) => send('post', '/reading/days', { day }).expect(200);
  const unread = (day: Day) =>
    send('delete', `/reading/days/${day}`).expect(200);
  const addBook = async () => {
    const response = await send('post', '/books', {
      title: '책',
      author: '나',
    });
    return (response.body as { _id: string })._id;
  };
  /** 독자의 것이 남은 컬렉션과 그 수 */
  const left = async (id = readerId) => {
    const found: Record<string, number> = {};
    for (const [name, model] of Object.entries(gardens.db.models)) {
      if (!model.schema.path('readerId')) continue;
      const count = await model.countDocuments({
        readerId: new Types.ObjectId(id),
      });
      if (count) found[name] = count;
    }
    return found;
  };
  /** 버튼으로 남긴 읽은 날을 바로 적는다 */
  const mark = (id: string, ...labels: Day[]) =>
    Promise.all(
      labels.map((day) =>
        days.create({
          readerId: new Types.ObjectId(id),
          day,
          marks: [{ source: 'button', recordedAt: new Date() }],
        }),
      ),
    );
  /** 첫 서버가 저장하기 바로 전에 다른 서버로 끼어든다 */
  const justBefore = (
    model: object,
    method: string,
    cutIn: () => PromiseLike<unknown>,
  ) => {
    const target = model as Record<string, (...args: unknown[]) => unknown>;
    const real = target[method].bind(model);
    jest.spyOn(target, method).mockImplementationOnce(async (...args) => {
      await cutIn();
      return real(...args);
    });
  };
  const owner = (id = readerId) => new Types.ObjectId(id);

  it('처음에는 책장뿐이고, 보기만 해서는 아무것도 적지 않는다', async () => {
    expect(await garden()).toEqual({
      today,
      seeds: 0,
      readDays: 0,
      lastReadOn: null,
      placedToday: false,
      size: 5,
      shelf: { x: 0, z: 3, turn: 0 },
      items: [],
      shop: [
        { kind: 'tree', price: 1, unlockAt: 0, unlocked: true },
        { kind: 'bench', price: 2, unlockAt: 3, unlocked: false },
      ],
      houses: [],
    });
    expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
  });

  it('읽은 날 하나로 하나를 놓고, 까닭을 알려 거절한다', async () => {
    expect((await place(wish(), 409)).reason).toBe('no-seed');
    await read(today);
    expect((await garden()).seeds).toBe(1);
    const tree = wish();
    const after = await place(tree);
    expect(after).toMatchObject({ seeds: 0, placedToday: true });
    expect(after.items).toEqual([
      { id: tree.id, kind: 'tree', x: 1, z: 0, turn: 0, placedOn: today },
    ]);
    await read(addDays(today, -1));
    expect(await place(wish({ z: 1 }), 409)).toMatchObject({
      reason: 'placed-today',
      message: '오늘은 이미 놓았어요.',
    });
    expect((await garden()).seeds).toBe(1);
    /** 남은 씨앗은 읽지 않은 내일에도 쓴다 */
    const next = await placeLater(1, wish({ z: 1 }));
    expect(next).toMatchObject({ seeds: 0, today: addDays(today, 1) });
    expect(next.items).toHaveLength(2);
  });

  it('마지막으로 읽은 날을 쪽수와 표시에서 함께 고른다', async () => {
    const lastReadOn = async () => (await garden()).lastReadOn;
    /** 여러 해를 쉰 독자에게도 있다 */
    await days.create({
      readerId: owner(),
      day: '2021-03-04',
      marks: [{ source: 'button', recordedAt: new Date() }],
    });
    expect(await lastReadOn()).toBe('2021-03-04');
    await logs.create({
      readerId: owner(),
      bookId: new Types.ObjectId(),
      day: logDayOf('2023-12-31'),
      pages: 3,
    });
    expect(await lastReadOn()).toBe('2023-12-31');
    /** 취소한 날과 0쪽은 읽은 날이 아니다 */
    await days.create({ readerId: owner(), day: '2024-06-01', marks: [] });
    await logs.create({
      readerId: owner(),
      bookId: new Types.ObjectId(),
      day: logDayOf('2024-06-02'),
      pages: 0,
    });
    expect(await lastReadOn()).toBe('2023-12-31');
    await read(today);
    expect(await lastReadOn()).toBe(today);
    /** 거절에 담아 주는 마당에도 있다 */
    await place(wish());
    expect((await place(wish({ z: 1 }), 409)).garden.lastReadOn).toBe(today);
    await unread(today);
    expect(await lastReadOn()).toBe('2023-12-31');
  });

  it('쪽수로 읽은 날도 씨앗이고, 하루에 여러 번 읽어도 하나다', async () => {
    const _id = await addBook();
    await send('patch', `/books/${_id}`, { currentPage: 5 });
    await send('patch', `/books/${_id}`, { currentPage: 9 });
    await read(today);
    expect(await garden()).toMatchObject({ seeds: 1, readDays: 1 });
  });

  it.each([
    ['책 없는 집', { kind: 'house', price: 0 }],
    ['상점에 없는 것', { kind: 'castle' }],
    ['칸이 아닌 자리', { x: 0.5 }],
    ['모서리 너머', { x: -1 }],
    ['없는 방향', { turn: 4 }],
    ['UUID가 아닌 id', { id: '1' }],
    ['모르는 값', { seeds: 9 }],
  ])('%s은 400이다', async (_name, extra: object) => {
    await place({ ...wish(), ...extra }, 400);
  });

  describe('동시 요청', () => {
    const together = (bodies: object[]) =>
      Promise.all(
        bodies.map((body, i) =>
          send('post', '/garden/items', body, apps[i % 2]).then((r) => ({
            status: r.status,
            reason: (r.body as Refused).reason,
          })),
        ),
      );

    it('같은 물건을 열 번 보내도 하나이고 모두 성공이다', async () => {
      await read(today);
      const tree = wish();
      const got = await together(Array.from({ length: 10 }, () => tree));
      expect(got.every(({ status }) => status === 200)).toBe(true);
      expect((await garden()).items).toHaveLength(1);
      /** 하루가 지나 다시 보내도 그대로다 */
      expect((await placeLater(1, tree)).items).toHaveLength(1);
    });

    it('다른 물건 열 개를 두 서버로 보내면 하나만 놓인다', async () => {
      for (let round = 0; round < 5; round += 1) {
        readerId = await signUp();
        token = await apps[0].get(JwtService).signAsync({ sub: readerId });
        for (let ago = 0; ago < 7; ago += 1) await read(addDays(today, -ago));
        /** 처음 생기는 마당과 이미 있는 마당은 막는 길이 다르다 */
        const old = round % 2;
        if (old) await placeLater(-1, wish());
        const cells = Array.from({ length: 10 }, (_, i) =>
          wish({ x: i % 5, z: i % 2 ? 1 : 2 }),
        );
        const got = await together(cells);
        expect(got.filter(({ status }) => status === 200)).toHaveLength(1);
        expect(
          got.filter(({ reason }) => reason === 'placed-today'),
        ).toHaveLength(9);
        expect(await garden()).toMatchObject({ seeds: 6 - old });
      }
    });

    it('하루의 제한이 없어도 씨앗보다 많이, 같은 칸에 놓이지 않는다', async () => {
      rules.perDay = null;
      for (const ago of [0, 1, 2]) await read(addDays(today, -ago));
      const got = await together([
        ...Array.from({ length: 4 }, () => wish({ x: 1, z: 1 })),
        wish({ x: 2, z: 0 }),
        wish({ x: 2, z: 1 }),
        wish({ x: 2, z: 2 }),
        wish({ x: 0, z: 1 }),
      ]);
      expect(got.filter(({ status }) => status === 200)).toHaveLength(3);
      const { items, seeds } = await garden();
      expect(seeds).toBe(0);
      expect(new Set(items.map(({ x, z }) => `${x},${z}`)).size).toBe(3);
    });
  });

  describe('옮기기와 돌리기', () => {
    const move = async (id: string, spot: object, status = 200) => {
      const response = await send('patch', `/garden/items/${id}`, spot);
      expect([response.status, response.body]).toEqual([
        status,
        expect.anything(),
      ]);
      return response.body as GardenView & Refused;
    };

    it('오늘 몫과 씨앗을 다 써도 몇 번이든 옮긴다', async () => {
      await read(today);
      const tree = wish();
      const placed = await place(tree);
      expect(placed).toMatchObject({ seeds: 0, placedToday: true });
      await move(tree.id, { x: 4, z: 4, turn: 0 });
      const after = await move(tree.id, { x: 4, z: 4, turn: 3 });
      expect(after).toEqual({
        ...placed,
        items: [{ ...placed.items[0], x: 4, z: 4, turn: 3 }],
      });
      /** 늦게 온 놓기를 다시 보내도 옮긴 자리 그대로다 */
      expect((await place(tree)).items).toEqual(after.items);
    });

    it('놓을 수 없는 칸, 없는 물건, 남의 물건, 빠진 값은 거절한다', async () => {
      await read(today);
      const tree = wish();
      await place(tree);
      const spot = { x: 1, z: 3, turn: 0 };
      expect((await move(tree.id, spot, 409)).reason).toBe('taken');
      expect((await move(tree.id, { ...spot, x: 5 }, 409)).reason).toBe(
        'taken',
      );
      await move(tree.id, { x: 1, z: 1 }, 400);
      await move(randomUUID(), { ...spot, z: 1 }, 404);
      readerId = await signUp();
      token = await apps[0].get(JwtService).signAsync({ sub: readerId });
      await move(tree.id, { ...spot, z: 1 }, 404);
    });

    it('옮기기 바로 전에 다른 물건이 그 칸에 와도 겹치지 않는다', async () => {
      rules.perDay = null;
      for (const ago of [0, 1]) await read(addDays(today, -ago));
      const [a, b] = [wish(), wish({ x: 2 })];
      await place(a);
      await place(b);
      const spot = { x: 4, z: 4, turn: 0 };
      justBefore(gardens, 'updateOne', () =>
        send('patch', `/garden/items/${b.id}`, spot, apps[1]).expect(200),
      );
      expect((await move(a.id, spot, 409)).reason).toBe('taken');
    });

    it('둘을 같은 칸으로 함께 옮겨도 겹치지 않고, 놓기와 함께 와도 잃지 않는다', async () => {
      rules.perDay = null;
      for (const ago of [0, 1, 2]) await read(addDays(today, -ago));
      const [a, b] = [wish(), wish({ x: 2 })];
      await place(a);
      await place(b);
      const got = await Promise.all([
        send('patch', `/garden/items/${a.id}`, { x: 4, z: 4, turn: 1 }),
        send(
          'patch',
          `/garden/items/${b.id}`,
          { x: 4, z: 4, turn: 2 },
          apps[1],
        ),
        send('post', '/garden/items', wish({ x: 3 }), apps[1]),
      ]);
      expect(got.map(({ status }) => status).sort()).toEqual([200, 200, 409]);
      const { items } = await garden();
      expect(items).toHaveLength(3);
      expect(new Set(items.map(({ x, z }) => `${x},${z}`)).size).toBe(3);
      expect(items.filter(({ x, z }) => x === 4 && z === 4)).toHaveLength(1);
    });
  });

  describe('책장 옮기기', () => {
    const moveShelf = async (spot: object, status = 200) => {
      const response = await send('patch', '/garden/shelf', spot);
      expect([response.status, response.body]).toEqual([
        status,
        expect.anything(),
      ]);
      return response.body as GardenView & Refused;
    };

    it('씨앗도 읽은 날도 없이 옮기고, 처음 자리 그대로면 저장하지 않는다', async () => {
      await moveShelf({ x: 0, z: 3, turn: 0 });
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
      const spot = { x: 4, z: 1, turn: 3 };
      expect(await moveShelf(spot)).toMatchObject({
        shelf: spot,
        items: [],
        placedToday: false,
      });
      await read(today);
      /** 비운 자리에는 놓을 수 있고, 새 자리의 두 칸에는 놓지 못한다 */
      expect((await place(wish({ x: 4, z: 2 }), 409)).reason).toBe('taken');
      await place(wish({ x: 0, z: 3 }));
      expect((await moveShelf({ x: 0, z: 3, turn: 0 }, 409)).reason).toBe(
        'taken',
      );
      await moveShelf({ x: 4, z: 0, turn: 0 }, 409);
      await moveShelf({ x: 1, z: 1, turn: 5 }, 400);
      expect((await garden()).shelf).toEqual(spot);
    });

    it('꺼져 있으면 거절하고 저장하지 않는다', async () => {
      process.env.FEATURE_GARDEN = 'false';
      const { reason } = await moveShelf({ x: 3, z: 1, turn: 0 }, 409);
      process.env.FEATURE_GARDEN = 'true';
      expect(reason).toBe('off');
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('책장을 저장하기 바로 전에 물건이 그 칸에 놓여도 겹치지 않는다', async () => {
      await read(today);
      const first = wish({ x: 3, z: 2 });
      /** 마당이 처음 생기는 때 */
      justBefore(gardens, 'create', () =>
        send('post', '/garden/items', first, apps[1]).expect(200),
      );
      const spot = { x: 2, z: 2, turn: 0 };
      expect((await moveShelf(spot, 409)).reason).toBe('taken');
      /** 이미 있는 마당 */
      justBefore(gardens, 'updateOne', () =>
        send(
          'patch',
          `/garden/items/${first.id}`,
          { x: 4, z: 4, turn: 0 },
          apps[1],
        ).expect(200),
      );
      expect((await moveShelf({ x: 3, z: 4, turn: 0 }, 409)).reason).toBe(
        'taken',
      );
    });

    it('물건을 저장하기 바로 전에 책장이 그 칸에 와도 겹치지 않는다', async () => {
      await read(today);
      const tree = wish();
      await place(tree);
      justBefore(gardens, 'updateOne', () =>
        send('patch', '/garden/shelf', { x: 3, z: 1, turn: 1 }, apps[1]).expect(
          200,
        ),
      );
      const late = await send('patch', `/garden/items/${tree.id}`, {
        x: 3,
        z: 2,
        turn: 0,
      }).expect(409);
      expect((late.body as Refused).reason).toBe('taken');
      /** 거절에 실린 마당은 끼어든 책장까지 담은 지금 것이다 */
      expect((late.body as Refused).garden).toEqual(await garden());
      expect((await garden()).shelf).toEqual({ x: 3, z: 1, turn: 1 });
    });
  });

  describe('마당이 꺼져 있으면', () => {
    beforeEach(() => (process.env.FEATURE_GARDEN = 'false'));
    afterEach(() => (process.env.FEATURE_GARDEN = 'true'));

    it('놓기와 옮기기를 거절하고 아무것도 저장하지 않는다', async () => {
      await read(today);
      expect(await place(wish(), 409)).toMatchObject({
        reason: 'off',
        garden: { seeds: 1, items: [] },
      });
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);

      process.env.FEATURE_GARDEN = 'true';
      const tree = wish();
      await place(tree);
      const before = await gardens.findOne({ readerId: owner() }).lean();
      process.env.FEATURE_GARDEN = 'false';
      const refused = await send('patch', `/garden/items/${tree.id}`, {
        x: 3,
        z: 3,
        turn: 1,
      });
      expect([refused.status, (refused.body as Refused).reason]).toEqual([
        409,
        'off',
      ]);
      expect(await gardens.findOne({ readerId: owner() }).lean()).toEqual(
        before,
      );
    });
  });

  describe('취소와 다시 채우기', () => {
    it('쓴 날을 취소해도 물건은 남고, 다시 채워도 씨앗이 또 생기지 않는다', async () => {
      await read(today);
      await place(wish());
      await unread(today);
      expect(await garden()).toMatchObject({ seeds: 0, readDays: 0 });
      expect((await garden()).items).toHaveLength(1);
      await read(today);
      expect(await garden()).toMatchObject({ seeds: 0, readDays: 1 });
      /** 빚도 없다 — 다음 읽은 날은 바로 씨앗이다 */
      await read(addDays(today, -1));
      expect((await garden()).seeds).toBe(1);
    });

    it('안 쓴 날을 취소하면 씨앗이 줄고, 연 물건은 다시 닫힌다', async () => {
      for (const ago of [0, 1, 2]) await read(addDays(today, -ago));
      const open = async () => (await garden()).shop[1].unlocked;
      expect(await open()).toBe(true);
      await unread(addDays(today, -2));
      expect((await garden()).seeds).toBe(2);
      expect(await open()).toBe(false);
      expect((await place(wish({ kind: 'bench', price: 2 }), 409)).reason).toBe(
        'locked',
      );
    });

    it('상점이 나오기 전의 읽은 날은 여는 데만 센다', async () => {
      await mark(readerId, ...[8, 9, 10].map((ago) => addDays(today, -ago)));
      expect(await garden()).toMatchObject({
        seeds: 0,
        readDays: 3,
        shop: [{ unlocked: true }, { unlocked: true }],
      });
    });
  });

  it('하루는 독자의 시간대로 정한다', async () => {
    await read(today);
    await read(addDays(today, -1));
    const at = new Date(`${today}T14:59:00Z`);
    const late = new Date(`${today}T15:01:00Z`);
    await service.place(readerId, wish(), SEOUL, at);
    await expect(
      service.place(readerId, wish({ z: 1 }), 'Europe/London', late),
    ).rejects.toMatchObject({ status: 409 });
    const next = await service.place(readerId, wish({ z: 1 }), SEOUL, late);
    expect(next.items.map(({ placedOn }) => placedOn)).toEqual([
      today,
      addDays(today, 1),
    ]);
  });

  describe('집', () => {
    const finishBook = async (pages = 5) => {
      const _id = await addBook();
      if (pages) await send('patch', `/books/${_id}`, { currentPage: pages });
      await send('post', `/books/${_id}/finish`);
      return _id;
    };
    const house = (bookId: string, extra: Partial<PlaceItemDto> = {}) =>
      wish({
        kind: 'house',
        price: 0,
        x: 3,
        book: { bookId, read: 0 },
        ...extra,
      });

    it('다 읽은 책마다 하나이고, 씨앗도 그날의 하나도 쓰지 않는다', async () => {
      const bookId = await finishBook();
      expect(await garden()).toMatchObject({
        seeds: 1,
        houses: [{ bookId, read: 0, price: 0 }],
      });
      await place(wish());
      const after = await place(house(bookId));
      expect(after).toMatchObject({ seeds: 0, houses: [] });
      expect(after.items[1]).toMatchObject({
        kind: 'house',
        book: { bookId, read: 0 },
      });
      expect((await place(house(bookId, { z: 1 }), 409)).reason).toBe(
        'no-house',
      );
      /** 완독을 취소했다 다시 눌러도, 책을 지워도 집은 하나다 */
      await send('post', `/books/${bookId}/resume`);
      await send('post', `/books/${bookId}/finish`);
      expect((await garden()).houses).toEqual([]);
      await send('delete', `/books/${bookId}`);
      expect((await garden()).items).toHaveLength(2);
    });

    it('책을 지우면 집은 남고 어느 책이었는지는 지운다', async () => {
      const [gone, kept] = [await finishBook(), await finishBook()];
      const first = house(gone);
      await place(first);
      await place(house(kept, { z: 1 }));
      await send('delete', `/books/${gone}`).expect(200);
      const { items, houses, placedToday } = await garden();
      expect(items.map(({ kind, book }) => [kind, book?.bookId])).toEqual([
        ['house', undefined],
        ['house', kept],
      ]);
      expect(houses).toEqual([]);
      /** 책을 잃은 집도 그날의 하나로 세지 않는다 */
      expect(placedToday).toBe(false);
      const saved = await gardens.findOne({ readerId: owner() }).lean();
      expect(JSON.stringify(saved)).not.toContain(gone);
      expect((await place(house(gone, { z: 2 }), 409)).reason).toBe('no-house');
      /** 늦게 온 같은 요청도 집을 늘리거나 책을 되살리지 않는다 */
      expect((await place(first)).items).toEqual(items);
    });

    it('집을 저장하기 바로 전에 책을 지워도 식별값이 남지 않는다', async () => {
      const bookId = await finishBook();
      justBefore(gardens, 'create', () =>
        send('delete', `/books/${bookId}`, undefined, apps[1]).expect(200),
      );
      const { items } = await place(house(bookId));
      expect(items).toHaveLength(1);
      expect(items[0].book).toBeUndefined();
    });

    it('먼저 허락된 집이 책을 지우기 바로 전에 저장돼도 식별값이 남지 않는다', async () => {
      const bookId = await finishBook();
      const { id, kind, x, z, turn } = house(bookId);
      const book = { bookId: new Types.ObjectId(bookId), read: 0 };
      justBefore(books, 'deleteOne', () =>
        gardens.create({
          readerId: owner(),
          rev: 1,
          items: [{ id, kind, x, z, turn, placedOn: today, book }],
        }),
      );
      await send('delete', `/books/${bookId}`).expect(200);
      const { items } = await garden();
      expect(items).toHaveLength(1);
      expect(items[0].book).toBeUndefined();
    });

    it('읽지 않고 다 읽음과 다시 읽기만 눌러서는 생기지 않는다', async () => {
      await finishBook(0);
      expect((await garden()).houses).toEqual([]);
      const bookId = await finishBook();
      await send('post', `/books/${bookId}/reread`);
      await send('post', `/books/${bookId}/finish`);
      expect((await garden()).houses).toEqual([{ bookId, read: 0, price: 0 }]);
    });

    it('다시 읽어 또 끝내면 하나 더이고, 상점이 나오기 전의 완독은 세지 않는다', async () => {
      const bookId = await finishBook();
      const ago = (count: number) => new Date(Date.now() - count * DAY_MS);
      await books.updateOne(
        { _id: bookId },
        {
          $set: {
            pastReads: [{ finishedAt: ago(30) }, { finishedAt: ago(4) }],
          },
        },
      );
      await logs.create(
        [31, 5].map((count) => ({
          readerId: owner(),
          bookId: new Types.ObjectId(bookId),
          day: logDayOf(addDays(today, -count)),
          pages: 3,
          createdAt: ago(count),
        })),
      );
      expect((await garden()).houses.map((one) => one.read)).toEqual([1, 2]);
    });

    it('시간대를 옮겨도 놓을 수 있는 집이 그대로다', async () => {
      const bookId = await finishBook();
      /** 서울 아침 8시에 적고 바로 다 읽었다 */
      const at = (time: string) => new Date(`${today}T${time}:00+09:00`);
      const mine = { readerId: owner() };
      await logs.collection.updateMany(mine, {
        $set: { createdAt: at('08:00') },
      });
      await books.updateOne({ _id: bookId }, { finishedAt: at('08:01') });
      for (const zone of [SEOUL, 'America/Los_Angeles', 'Europe/London']) {
        const { houses } = await service.view(readerId, zone);
        expect([zone, houses]).toEqual([zone, [{ bookId, read: 0, price: 0 }]]);
      }
    });

    it('쪽수를 고쳤다 다시 적기를 되풀이해도 읽은 날보다 많이 받지 못한다', async () => {
      const bookId = await finishBook();
      await place(house(bookId));
      for (let round = 1; round < 4; round += 1) {
        await send('patch', `/books/${bookId}`, { currentPage: 0 }).expect(200);
        await send('patch', `/books/${bookId}`, { currentPage: 5 }).expect(200);
        expect((await garden()).houses).toEqual([]);
        await send('post', `/books/${bookId}/reread`);
        await send('patch', `/books/${bookId}`, { currentPage: 5 }).expect(200);
        await send('post', `/books/${bookId}/finish`);
        for (const zone of [SEOUL, 'America/Los_Angeles', 'Pacific/Auckland']) {
          expect((await service.view(readerId, zone)).houses).toEqual([]);
        }
      }
    });

    it('남의 책으로는 놓지 못한다', async () => {
      const bookId = await finishBook();
      readerId = await signUp();
      token = await apps[0].get(JwtService).signAsync({ sub: readerId });
      expect((await place(house(bookId), 409)).reason).toBe('no-house');
    });
  });

  describe('익명 → 계정', () => {
    const bothPlaced = async () => {
      await read(today);
      const theirs = (await place(wish())).items[0];
      const into = await account();
      await mark(into, today);
      await placeLater(0, wish(), into);
      return { into, theirs };
    };
    const view = (id: string) => service.view(id, SEOUL);

    it('두 마당을 합친다 — 계정의 것은 제자리, 겹친 것은 옆 칸', async () => {
      const { into, theirs } = await bothPlaced();
      const before = (await view(into)).items[0];
      await merge.absorb(readerId, into);
      const after = await view(into);
      expect(after.items[0]).toEqual(before);
      expect(after.items[1].id).toBe(theirs.id);
      const cells = after.items.map(({ x, z }) => `${x},${z}`);
      expect(new Set(cells).size).toBe(2);
      /** 같은 날을 양쪽에서 썼어도 빚이 없다 */
      expect(after).toMatchObject({ seeds: 0, readDays: 1 });
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('마당이 없던 계정에는 그대로 옮긴다', async () => {
      await read(today);
      const { items } = await place(wish());
      const into = await account();
      await merge.absorb(readerId, into);
      expect((await view(into)).items).toEqual(items);
    });

    it('책장은 계정의 자리에 두고, 겹치는 물건이 비킨다', async () => {
      await read(today);
      await place(wish({ x: 4, z: 1 }));
      await send('patch', '/garden/shelf', { x: 2, z: 2, turn: 0 }).expect(200);
      const into = await account();
      const spot = { x: 3, z: 1, turn: 0 as const };
      await service.moveShelf(into, spot, SEOUL);
      await merge.absorb(readerId, into);
      const { shelf, items } = await view(into);
      expect(shelf).toEqual(spot);
      expect(items).toHaveLength(1);
      expect(['3,1', '4,1']).not.toContain(`${items[0].x},${items[0].z}`);
    });

    it('계정이 물건만 놓았으면 책장은 처음 자리다', async () => {
      const { into } = await bothPlaced();
      await send('patch', '/garden/shelf', { x: 2, z: 2, turn: 0 }).expect(200);
      await merge.absorb(readerId, into);
      expect((await view(into)).shelf).toEqual(rules.shelf);
    });

    it('익명 독자를 지우기 바로 전에 바꾼 마당도 계정으로 간다', async () => {
      const into = await account();
      /** 읽은 날은 이미 옮겨 가 씨앗이 없으니 책장으로 본다 */
      const spot = { x: 3, z: 1, turn: 0 };
      justBefore(readers, 'deleteOne', () =>
        send('patch', '/garden/shelf', spot, apps[1]).expect(200),
      );
      await merge.absorb(readerId, into);
      expect((await view(into)).shelf).toEqual(spot);
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('합치는 사이 계정을 지우면 옮긴 것이 하나도 남지 않는다', async () => {
      await addBook();
      await read(today);
      await place(wish());
      const into = await account();
      justBefore(gardens, 'create', () =>
        apps[1].get(AccountDeletionService).remove(into),
      );
      await merge.absorb(readerId, into);
      expect([await left(), await left(into)]).toEqual([{}, {}]);
    });

    it('마당이 없던 계정은 옮긴 책장까지 그대로 받는다', async () => {
      const spot = { x: 2, z: 2, turn: 1 };
      await send('patch', '/garden/shelf', spot).expect(200);
      const into = await account();
      await merge.absorb(readerId, into);
      expect((await view(into)).shelf).toEqual(spot);
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('도중에 끊겨도 다시 하면 이어지고 물건이 늘지 않는다', async () => {
      const { into } = await bothPlaced();
      jest
        .spyOn(gardens, 'deleteOne')
        .mockImplementationOnce(
          () => Promise.reject(new Error('끊김')) as never,
        );
      await expect(merge.absorb(readerId, into)).rejects.toThrow('끊김');
      const half = (await view(into)).items;
      expect(half).toHaveLength(2);
      await merge.absorb(readerId, into);
      expect((await view(into)).items).toEqual(half);
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('합치는 사이 계정에 하나를 더 놓아도 잃지 않는다', async () => {
      for (let round = 0; round < 10; round += 1) {
        readerId = await signUp();
        token = await apps[0].get(JwtService).signAsync({ sub: readerId });
        await read(today);
        await place(wish());
        const into = await account();
        await mark(into, today);
        const [, placed] = await Promise.allSettled([
          merge.absorb(readerId, into),
          placeLater(0, wish({ x: 3 }), into),
        ]);
        /** 합친 것이 먼저면 오늘 몫을 이미 쓴 것이라 거절될 수 있다 */
        expect((await view(into)).items).toHaveLength(
          placed.status === 'fulfilled' ? 2 : 1,
        );
      }
    });
  });

  describe('독자를 지우기 바로 전에', () => {
    const removeWith = async (cutIn: () => PromiseLike<unknown>) => {
      justBefore(readers, 'deleteOne', cutIn);
      await send('delete', '/readers/me').expect(204);
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
    };

    it('책장을 옮겨도 마당이 남지 않는다', () =>
      removeWith(() =>
        send('patch', '/garden/shelf', { x: 3, z: 1, turn: 0 }, apps[1]).expect(
          200,
        ),
      ));

    it('책을 더하고 오늘 읽었다고 눌러도 아무것도 남지 않는다', async () => {
      await removeWith(async () => {
        const other = (path: string, body: object) =>
          send('post', path, body, apps[1]);
        const added = await other('/books', { title: '책', author: '나' });
        const bookId = (added.body as { _id: string })._id;
        await send(
          'patch',
          `/books/${bookId}`,
          { currentPage: 5 },
          apps[1],
        ).expect(200);
        await other('/sentences', { bookId, text: 'A line.' }).expect(201);
        await other('/reading/days', { day: today }).expect(200);
        expect(await books.countDocuments({ readerId: owner() })).toBe(1);
      });
      expect(await left()).toEqual({});
    });

    it('먼저 허락된 물건이 늦게 저장돼도 마당이 남지 않는다', async () => {
      await read(today);
      /** 놓기로 정한 뒤 저장하기 직전에 삭제가 끝까지 간다 */
      justBefore(gardens, 'create', () => removeWith(() => Promise.resolve()));
      await send('post', '/garden/items', wish()).expect(200);
      expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);

      /** 또는 독자만 남았을 때 저장된다 */
      readerId = await signUp();
      token = await apps[0].get(JwtService).signAsync({ sub: readerId });
      const { id, kind, x, z, turn } = wish();
      const item = { id, kind, x, z, turn, placedOn: today };
      await removeWith(() =>
        gardens.create({ readerId: owner(), rev: 1, items: [item] }),
      );
    });
  });

  it('계정을 지우면 마당도 지운다', async () => {
    await read(today);
    await place(wish());
    await send('delete', '/readers/me').expect(204);
    expect(await gardens.countDocuments({ readerId: owner() })).toBe(0);
  });

  it('1.0.2 앱이 받는 답은 마당에 놓기 전과 같다', async () => {
    const _id = await addBook();
    await send('patch', `/books/${_id}`, { currentPage: 5 });
    const [year, month] = today.split('-').map(Number);
    /** 시간대 헤더를 보내지 않는다 */
    const seen = () =>
      Promise.all(
        [
          '/books',
          '/books?finished=false',
          `/books/${_id}`,
          '/reading/week',
          '/reading/range',
          `/reading/days?year=${year}&month=${month}`,
          '/reading/genres',
          '/readers/me',
          '/auth/me',
        ].map(
          async (path) => (await send('get', path).expect(200)).body as object,
        ),
      );
    const before = await seen();
    await place(wish());
    expect(await seen()).toEqual(before);
    expect(JSON.stringify(before)).not.toMatch(/garden|seed/i);
  });
});
