import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { Model } from 'mongoose';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ASK_MODEL, ModelUnavailable } from '../src/asks/model/ask-model';
import { ReaderMergeService } from '../src/auth/reader-merge.service';
import { BooksService } from '../src/books/books.service';
import type { UpdateBookDto } from '../src/books/dto/book.dto';
import { addDays, dayIn, type Day } from '../src/common/time-zone';
import { Reader } from '../src/readers/reader.schema';
import { ReadingDay } from '../src/reading/reading-day.schema';
import { logDayOf, ReadingLog } from '../src/reading/reading-log.schema';
import {
  ReadingService,
  type ReadingDayView,
} from '../src/reading/reading.service';

/**
 * 실제 몽고로 돈다 — 유일 인덱스, 동시 요청, 집계의 시간대는 가짜 모델로 확인할 수 없다.
 * 로컬 몽고가 아니면 아무것도 하지 않고 멈춘다. 만든 독자의 것만 지운다.
 */
const DATABASE = 'mongodb://127.0.0.1:27017/reread_test';
process.env.MONGODB_URI = DATABASE;

const SEOUL = 'Asia/Seoul';

type BookView = {
  _id: string;
  status: string;
  currentPage: number;
  startPage?: number;
  pinned: boolean;
  stoppedAt?: string;
  finishedAt?: string;
  lastReadAt?: string;
  pastReads: { startedAt?: string; finishedAt: string }[];
};
type Week = {
  today: Day;
  days: ReadingDayView[];
  readDays: number;
  fillable: Day[];
  daysRead: number;
  streak: number;
};

describe('읽기 기록 (e2e)', () => {
  let app: INestApplication<App>;
  let readers: Model<Reader>;
  let days: Model<ReadingDay>;
  let logs: Model<ReadingLog>;
  let reading: ReadingService;
  let token: string;
  let readerId: string;
  const made: string[] = [];
  const today = dayIn(new Date(), SEOUL);

  const start = async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      /** 진짜 모델을 부르지 않는다 — 돈이 든다 */
      .overrideProvider(ASK_MODEL)
      .useValue({
        modelName: 'fake',
        answer: () => Promise.reject(new ModelUnavailable('시험')),
      })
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
    /** 듣고 있지 않으면 supertest가 요청마다 서버를 열고 닫아, 동시에 보낸 요청이 끊긴다 */
    await app.listen(0, '127.0.0.1');
    return app;
  };

  beforeAll(async () => {
    app = await start();
    readers = app.get(getModelToken(Reader.name));
    days = app.get(getModelToken(ReadingDay.name));
    logs = app.get(getModelToken(ReadingLog.name));
    reading = app.get(ReadingService);
    expect(days.db.host).toBe('127.0.0.1');
    await days.init();
    await logs.init();
  });

  const signUp = async (accounts: object[] = []) => {
    const reader = await readers.create({ nickname: '시험 독자', accounts });
    made.push(reader.id);
    return reader.id;
  };

  beforeEach(async () => {
    readerId = await signUp();
    token = await app.get(JwtService).signAsync({ sub: readerId });
  });

  afterAll(async () => {
    for (const id of made) {
      const readerId = new Types.ObjectId(id);
      for (const model of Object.values(days.db.models)) {
        if (model.modelName !== Reader.name) {
          await model.deleteMany({ readerId });
        }
      }
      await readers.deleteOne({ _id: readerId });
    }
    await app.close();
  });

  async function call<T>(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
    options: { zone?: string; expect?: number; on?: typeof app } = {},
  ): Promise<T> {
    const sent = request((options.on ?? app).getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${token}`);
    if (options.zone) sent.set('X-Time-Zone', options.zone);
    const response = await (body ? sent.send(body) : sent);
    const wanted = options.expect;
    if (wanted ? response.status !== wanted : response.status >= 300) {
      throw new Error(
        `${method} ${path}: ${response.status} ${JSON.stringify(response.body)}`,
      );
    }
    return response.body as T;
  }

  const addBook = (extra: object = {}) =>
    call<BookView>('post', '/books', { title: '책', author: '누구', ...extra });
  const week = () => call<Week>('get', '/reading/week');
  const todayView = async () => (await week()).days.at(-1)!;
  const owner = () => new Types.ObjectId(readerId);

  describe('시작한 쪽', () => {
    it('등록할 때 적은 쪽수는 읽은 양에도 읽은 날에도 들지 않는다', async () => {
      const book = await addBook({ currentPage: 200 });
      expect(book).toMatchObject({ startPage: 200, currentPage: 200 });
      expect(await todayView()).toMatchObject({ pages: 0, read: false });

      await call('patch', `/books/${book._id}`, { currentPage: 210 });
      expect(await todayView()).toMatchObject({
        pages: 10,
        read: true,
        sources: ['pages'],
      });
    });

    it('시작한 쪽보다 앞으로 고치면 거기서 시작한 것이 된다', async () => {
      const book = await addBook({ currentPage: 200 });
      await call('patch', `/books/${book._id}`, { currentPage: 210 });
      const fixed = await call<BookView>('patch', `/books/${book._id}`, {
        currentPage: 195,
      });
      expect(fixed.startPage).toBe(195);
      expect(await todayView()).toMatchObject({ pages: 0, read: false });

      await call('patch', `/books/${book._id}`, { currentPage: 205 });
      expect((await todayView()).pages).toBe(10);
    });

    it('시작한 쪽이 없는 옛 책은 예전처럼 처음부터 센다', async () => {
      const book = await addBook();
      await days.db
        .model('Book')
        .updateOne(
          { _id: book._id },
          { $unset: { startPage: 1 }, $set: { currentPage: 67 } },
        );
      await logs.create({
        readerId: owner(),
        bookId: new Types.ObjectId(book._id),
        day: logDayOf(today),
        pages: 67,
      });
      const fixed = await call<BookView>('patch', `/books/${book._id}`, {
        currentPage: 30,
      });
      expect(fixed.startPage).toBeUndefined();
      expect((await todayView()).pages).toBe(30);
    });
  });

  describe('줄였다가 바로잡기', () => {
    const books = () => days.db.model('Book');
    const move = (id: string, ...pages: number[]) =>
      pages.reduce<Promise<BookView | undefined>>(
        (before, currentPage) =>
          before.then(() =>
            call<BookView>('patch', `/books/${id}`, { currentPage }),
          ),
        Promise.resolve(undefined),
      );
    /** 앞선 날들에 읽은 책 — 어제부터 거슬러 적는다 */
    const readBefore = async (...pages: number[]) => {
      const { _id } = await addBook();
      await logs.insertMany(
        pages.map((count, index) => ({
          readerId: owner(),
          bookId: new Types.ObjectId(_id),
          day: logDayOf(addDays(today, -1 - index)),
          pages: count,
        })),
      );
      const currentPage = pages.reduce((sum, count) => sum + count, 0);
      await books().updateOne({ _id }, { currentPage });
      return _id;
    };
    /** 오늘부터 거슬러 며칠치 쪽수 */
    const recent = async (count: number) =>
      (await week()).days
        .slice(-count)
        .reverse()
        .map((day) => day.pages);

    it.each([
      ['200 → 20 → 200', [20, 200], 0, 200],
      ['200 → 21 → 210', [21, 210], 10, 200],
      ['200 → 100 → 20 → 200', [100, 20, 200], 0, 200],
      ['200 → 20 → 20 → 205', [20, 20, 205], 5, 200],
      /** 되돌린 것이 아니면 평소처럼 센다 */
      ['200 → 20 → 30', [20, 30], 10, 20],
      /** 한 번 앞으로 옮긴 뒤에는 되살리지 않는다 */
      ['200 → 20 → 30 → 200', [20, 30, 200], 180, 20],
      ['200 → 210 → 20 → 210', [210, 20, 210], 10, 200],
    ])('%s', async (_name, pages, read, startPage) => {
      const { _id } = await addBook({ currentPage: 200 });
      const book = await move(_id, ...pages);
      expect(book).toMatchObject({ startPage, currentPage: pages.at(-1) });
      expect(book).not.toHaveProperty('correction');
      expect(await todayView()).toMatchObject({
        pages: read,
        read: read > 0,
      });
    });

    it('앞선 날들에서 덜어낸 쪽수는 그날로 돌아간다', async () => {
      const id = await readBefore(100, 100);
      await move(id, 20);
      expect(await recent(3)).toEqual([0, 0, 20]);
      await move(id, 200);
      expect(await recent(3)).toEqual([0, 100, 100]);
      expect((await todayView()).read).toBe(false);
    });

    it('잇달아 두 번 줄였어도 모두 돌아간다', async () => {
      const id = await readBefore(100, 100);
      await move(id, 150, 20, 210);
      expect(await recent(3)).toEqual([10, 100, 100]);
    });

    it('오늘 읽은 것도 되살리고 처음 적은 때를 지킨다', async () => {
      const id = await readBefore(30);
      await move(id, 50);
      const [row] = await logs.find({
        bookId: new Types.ObjectId(id),
        day: logDayOf(today),
      });
      await move(id, 5);
      expect((await todayView()).read).toBe(false);
      await move(id, 50);
      expect(await recent(2)).toEqual([20, 30]);
      const saved = await days.findOne({ readerId: owner(), day: today });
      expect(saved!.marks[0].recordedAt).toEqual(row.get('createdAt'));
    });

    it('앞으로 잘못 적었다 고친 뒤 더 읽으면 더 읽은 만큼만 센다', async () => {
      const id = await readBefore(30);
      await move(id, 200, 30);
      expect(await recent(2)).toEqual([0, 30]);
      await move(id, 40);
      expect(await recent(2)).toEqual([10, 30]);
    });

    it('시작한 쪽이 없는 옛 책도 되살린다', async () => {
      const id = await readBefore(100);
      await books().updateOne({ _id: id }, { $unset: { startPage: 1 } });
      const book = await move(id, 10, 100);
      expect(book!.startPage).toBeUndefined();
      expect(await recent(2)).toEqual([0, 100]);
    });

    it('되돌리기만 한 것은 그만 읽던 책을 다시 읽는 것이 아니다', async () => {
      const { _id } = await addBook({ currentPage: 200 });
      await call('post', `/books/${_id}/stop`);
      expect(await move(_id, 20, 200)).toMatchObject({ status: 'stopped' });
      expect(await move(_id, 201)).toMatchObject({ status: 'reading' });
    });

    it('다시 읽기를 시작하면 지난번에 줄인 것은 되살리지 않는다', async () => {
      const id = await readBefore(100);
      await move(id, 20);
      await call('post', `/books/${id}/finish`);
      await call('post', `/books/${id}/reread`);
      await move(id, 100);
      expect(await recent(2)).toEqual([100, 20]);
    });

    it('바로잡기가 동시에 여러 번 와도 한 번만 되살린다', async () => {
      const id = await readBefore(100, 100);
      await move(id, 20);
      await Promise.all(Array.from({ length: 8 }, () => move(id, 210)));
      expect(await recent(3)).toEqual([10, 100, 100]);
    });

    it('옛 서버가 그 사이 진도를 옮겼으면 되살리지 않는다', async () => {
      const id = await readBefore(100, 100);
      await move(id, 20);
      await books().updateOne({ _id: id }, { currentPage: 200 });
      await logs.create({
        readerId: owner(),
        bookId: new Types.ObjectId(id),
        day: logDayOf(today),
        pages: 180,
      });
      await move(id, 210);
      expect(await recent(3)).toEqual([190, 0, 20]);
    });

    describe('날이 바뀐 뒤', () => {
      const first = new Date('2026-12-21T03:00:00Z');
      const next = new Date('2026-12-22T03:00:00Z');
      const third = new Date('2026-12-23T03:00:00Z');
      const moveAt = async (id: string, now: Date, ...pages: number[]) => {
        for (const currentPage of pages) {
          await app
            .get(BooksService)
            .update(readerId, id, { currentPage } as UpdateBookDto, SEOUL, now);
        }
      };
      const december = async () =>
        (await reading.month(readerId, 2026, 12))
          .filter((row) => row.read)
          .map((row) => [row.day, row.pages]);

      it('35를 53으로 잘못 적었다 고친 뒤 60까지 읽으면 25쪽이다', async () => {
        const { _id } = await addBook();
        await moveAt(_id, first, 53, 35);
        await moveAt(_id, next, 60);
        expect(await december()).toEqual([
          ['2026-12-21', 35],
          ['2026-12-22', 25],
        ]);
      });

      it('53쪽으로 잘못 등록했다 35로 고친 뒤 60까지 읽으면 25쪽이다', async () => {
        const { _id } = await addBook({ currentPage: 53 });
        await moveAt(_id, first, 35);
        await moveAt(_id, next, 60);
        expect(await december()).toEqual([['2026-12-22', 25]]);
        expect(await call('get', `/books/${_id}`)).toMatchObject({
          startPage: 35,
        });
      });

      it('줄이기 전과 똑같은 쪽까지 읽어도 읽은 날이다', async () => {
        const { _id } = await addBook();
        await moveAt(_id, first, 53, 35);
        await moveAt(_id, next, 53);
        expect(await december()).toEqual([
          ['2026-12-21', 35],
          ['2026-12-22', 18],
        ]);
      });

      it('날을 넘겨 다시 줄였으면 그날 줄인 것만 되돌린다', async () => {
        const { _id } = await addBook();
        await moveAt(_id, first, 100, 80);
        await moveAt(_id, next, 20, 80);
        expect(await december()).toEqual([['2026-12-21', 80]]);
        await moveAt(_id, third, 90);
        expect(await december()).toEqual([
          ['2026-12-21', 80],
          ['2026-12-23', 10],
        ]);
      });

      it('날은 독자의 시간대로 바뀐다', async () => {
        const { _id } = await addBook({ currentPage: 200 });
        /** 서울의 23:59와 다음 날 00:01 — UTC로는 같은 날이다 */
        await moveAt(_id, new Date('2026-12-21T14:59:00Z'), 20);
        await moveAt(_id, new Date('2026-12-21T15:01:00Z'), 200);
        expect(await december()).toEqual([['2026-12-22', 180]]);
      });
    });

    it('지금 쪽이 시작한 쪽보다 앞인 책은 옮긴 만큼만 센다', async () => {
      const { _id } = await addBook({ currentPage: 200 });
      await books().updateOne({ _id }, { currentPage: 150 });
      expect(await move(_id, 160)).toMatchObject({ startPage: 150 });
      expect((await todayView()).pages).toBe(10);
      expect(await move(_id, 140)).toMatchObject({ startPage: 140 });
      expect((await todayView()).pages).toBe(0);
    });
  });

  it('다 읽은 책 수는 책장에서 세고, 저장된 숫자보다 줄지 않는다', async () => {
    const count = async (path: string) =>
      (await call<{ booksFinished: number }>('get', path)).booksFinished;
    const [a, b] = [await addBook(), await addBook()];
    expect(await count('/readers/me')).toBe(0);
    await call('post', `/books/${a._id}/finish`);
    await call('patch', `/books/${b._id}`, {
      finishedAt: new Date().toISOString(),
    });
    expect(await count('/readers/me')).toBe(2);
    expect(await count('/auth/me')).toBe(2);
    await call('post', `/books/${a._id}/resume`);
    expect(await count('/readers/me')).toBe(1);

    await readers.updateOne({ _id: readerId }, { booksFinished: 5 });
    expect(await count('/readers/me')).toBe(5);
  });

  describe('읽은 날', () => {
    it('같은 진도를 동시에 여러 번 보내도 한 번만 센다', async () => {
      const book = await addBook();
      await Promise.all(
        Array.from({ length: 8 }, () =>
          call('patch', `/books/${book._id}`, { currentPage: 20 }),
        ),
      );
      expect((await todayView()).pages).toBe(20);
      const rows = await days.find({ readerId: owner() });
      expect(rows).toHaveLength(1);
      expect(rows[0].marks).toHaveLength(1);
    });

    it.each([
      ['시작한 쪽이 있는 책', false],
      ['시작한 쪽이 없는 옛 책', true],
    ])(
      '%s: 서로 다른 진도가 동시에 와도 기록의 합은 책의 진도와 같다',
      async (_name, legacy) => {
        for (let round = 0; round < 10; round += 1) {
          const { _id } = await addBook();
          if (legacy) {
            await days.db
              .model('Book')
              .updateOne({ _id }, { $unset: { startPage: 1 } });
          }
          await Promise.all(
            [40, 10, 25, 5, 60, 0, 30, 15].map((currentPage) =>
              call('patch', `/books/${_id}`, { currentPage }),
            ),
          );
          const book = await call<BookView>('get', `/books/${_id}`);
          const rows = await logs.find({ bookId: new Types.ObjectId(_id) });
          expect(rows.reduce((sum, row) => sum + row.pages, 0)).toBe(
            book.currentPage,
          );
          expect(rows.every((row) => row.pages > 0)).toBe(true);
        }
      },
      /** 요청을 80번 보낸다 — 다른 검사와 함께 돌리면 기본 5초에 가깝다 */
      20_000,
    );

    it('꺼진 서버가 남긴 잠금은 시간이 지나면 넘겨받고, 응답에는 싣지 않는다', async () => {
      const { _id } = await addBook();
      const books = days.db.model('Book');
      const lock = (until: number) =>
        books.updateOne(
          { _id },
          {
            $set: {
              progressLock: {
                key: new Types.ObjectId(),
                until: new Date(until),
              },
            },
          },
        );
      await lock(Date.now() - 1);
      await call('patch', `/books/${_id}`, { currentPage: 5 });
      await lock(Date.now() + 300);
      await call('patch', `/books/${_id}`, { currentPage: 8 });

      const [row] = await books.collection
        .find({ _id: new Types.ObjectId(_id) })
        .toArray();
      expect(row).toMatchObject({ currentPage: 8 });
      expect(row).not.toHaveProperty('progressLock');

      await lock(Date.now() + 60_000);
      expect(await call('get', `/books/${_id}`)).not.toHaveProperty(
        'progressLock',
      );
    });

    it('풀리지 않는 잠금이 있어도 진도는 고쳐지고, 잠금은 사라진다', async () => {
      const { _id } = await addBook();
      const books = days.db.model('Book');
      /** 시계가 틀린 서버가 남긴 것처럼 하루 뒤까지 걸린 잠금 */
      await books.updateOne(
        { _id },
        {
          $set: {
            progressLock: {
              key: new Types.ObjectId(),
              until: new Date(Date.now() + 86_400_000),
            },
          },
        },
      );
      const book = await call<BookView>('patch', `/books/${_id}`, {
        currentPage: 5,
      });
      expect(book.currentPage).toBe(5);
      expect((await todayView()).pages).toBe(5);
      expect(
        await books.countDocuments({ _id, progressLock: { $exists: true } }),
      ).toBe(0);
    }, 20_000);

    it('고치다 실패해도 잠금은 바로 풀린다', async () => {
      const { _id } = await addBook({ pages: 100 });
      await call(
        'patch',
        `/books/${_id}`,
        { currentPage: 101 },
        { expect: 400 },
      );
      expect(
        await days.db
          .model('Book')
          .countDocuments({ _id, progressLock: { $exists: true } }),
      ).toBe(0);
    });

    it('서버 두 대가 함께 돌아도 기록의 합은 책의 진도와 같다', async () => {
      const other = await start();
      try {
        for (let round = 0; round < 5; round += 1) {
          const { _id } = await addBook();
          await Promise.all(
            [40, 10, 25, 5, 60, 0, 30, 15].map((currentPage, index) =>
              call(
                'patch',
                `/books/${_id}`,
                { currentPage },
                { on: index % 2 ? other : app },
              ),
            ),
          );
          const book = await call<BookView>('get', `/books/${_id}`);
          const rows = await logs.find({ bookId: new Types.ObjectId(_id) });
          expect(rows.reduce((sum, row) => sum + row.pages, 0)).toBe(
            book.currentPage,
          );
        }
      } finally {
        await other.close();
      }
    }, 20_000);

    it('진도와 책 지우기가 동시에 와도 주인 없는 쪽수가 남지 않는다', async () => {
      for (let round = 0; round < 10; round += 1) {
        const { _id } = await addBook();
        await Promise.allSettled([
          call('patch', `/books/${_id}`, { currentPage: 9 }),
          call('delete', `/books/${_id}`),
          call('patch', `/books/${_id}`, { currentPage: 12 }),
        ]);
        expect(
          await logs.countDocuments({ bookId: new Types.ObjectId(_id) }),
        ).toBe(0);
      }
    });

    it('버튼을 동시에 여러 번 눌러도 하루 하나이고 처음 적은 시각이 남는다', async () => {
      await Promise.all(
        Array.from({ length: 8 }, () =>
          call('post', '/reading/days', { day: today }),
        ),
      );
      const [first] = await days.find({ readerId: owner() });
      expect(first.marks.map((mark) => mark.source)).toEqual(['button']);

      await call('post', '/reading/days', { day: today });
      const rows = await days.find({ readerId: owner() });
      expect(rows).toHaveLength(1);
      expect(rows[0].marks[0].recordedAt).toEqual(first.marks[0].recordedAt);
    });

    it('쪽수 없는 날은 새 값에만 들고, 옛 앱이 보는 값은 그대로다', async () => {
      const view = await call<ReadingDayView>('post', '/reading/days', {
        day: today,
      });
      expect(view).toMatchObject({
        day: today,
        date: `${today}T12:00:00.000Z`,
        pages: 0,
        read: true,
        sources: ['button'],
      });
      expect(await week()).toMatchObject({
        today,
        readDays: 1,
        daysRead: 0,
        streak: 0,
      });
    });

    it('지난 7일까지 채우고, 채운 시각을 남긴다', async () => {
      const oldest = addDays(today, -7);
      expect((await week()).fillable).toHaveLength(7);
      const view = await call<ReadingDayView>('post', '/reading/days', {
        day: oldest,
      });
      expect(view.sources).toEqual(['backfill']);
      expect((await week()).fillable).not.toContain(oldest);

      const [row] = await days.find({ readerId: owner() });
      expect(dayIn(row.marks[0].recordedAt, SEOUL)).toBe(today);
    });

    it.each([
      ['8일 전', () => addDays(today, -8)],
      ['내일', () => addDays(today, 1)],
      ['없는 날', () => '2026-02-31'],
      ['다른 모양', () => '2026-W10'],
    ])('%s은 받지 않는다', async (_name, day) => {
      await call('post', '/reading/days', { day: day() }, { expect: 400 });
      expect(await days.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('취소는 직접 누른 표시만 떼고, 두 번 해도 같다', async () => {
      const book = await addBook();
      await call('post', '/reading/days', { day: today });
      const empty = await call<ReadingDayView>(
        'delete',
        `/reading/days/${today}`,
      );
      expect(empty.read).toBe(false);
      await call('delete', `/reading/days/${today}`);

      await call('post', '/reading/days', { day: today });
      await call('patch', `/books/${book._id}`, { currentPage: 5 });
      const kept = await call<ReadingDayView>(
        'delete',
        `/reading/days/${today}`,
      );
      expect(kept).toMatchObject({ read: true, sources: ['pages'] });
    });

    it('남의 책으로는 표시하지 못한다', async () => {
      const book = await addBook();
      token = await app.get(JwtService).signAsync({ sub: await signUp() });
      await call(
        'post',
        '/reading/days',
        { day: today, bookId: book._id },
        { expect: 404 },
      );
    });

    it('오늘 읽었다고 하면 그 책이 최근에 읽은 책이 된다', async () => {
      const book = await addBook();
      await call('post', `/books/${book._id}/stop`);
      await call('post', '/reading/days', { day: today, bookId: book._id });
      const after = await call<BookView>('get', `/books/${book._id}`);
      expect(after.lastReadAt).toBeDefined();
      expect(after.status).toBe('reading');
    });

    it('문장을 담은 날도 읽은 날이고, 다시 묻는 건 아니다', async () => {
      const book = await addBook();
      const sentence = await call<{ _id: string }>('post', '/sentences', {
        bookId: book._id,
        text: 'A line.',
      });
      expect((await todayView()).sources).toEqual(['sentence']);

      await days.deleteMany({ readerId: owner() });
      await call('post', '/asks', {
        sentenceId: sentence._id,
        picks: ['line'],
      });
      expect((await todayView()).read).toBe(false);

      await call('post', '/asks', {
        bookId: book._id,
        sentences: [{ text: 'Another line.', picks: ['line'] }],
      });
      expect((await todayView()).sources).toEqual(['sentence']);
    });
  });

  describe('자정과 시간대', () => {
    const before = new Date('2026-12-21T14:59:00Z');
    const after = new Date('2026-12-21T15:01:00Z');
    const december = () =>
      reading
        .month(readerId, 2026, 12)
        .then((rows) =>
          rows.filter((row) => row.read).map((row) => [row.day, row.pages]),
        );

    it('서울의 자정 앞뒤는 다른 날이다', async () => {
      const book = new Types.ObjectId().toString();
      await reading.record(readerId, book, 3, SEOUL, before);
      await reading.record(readerId, book, 4, SEOUL, after);
      expect(await december()).toEqual([
        ['2026-12-21', 3],
        ['2026-12-22', 4],
      ]);
    });

    it('시간대를 옮겨도 이미 적은 날은 그대로다', async () => {
      const book = new Types.ObjectId().toString();
      await reading.record(readerId, book, 3, SEOUL, after);
      await reading.record(readerId, book, 4, 'America/New_York', after);
      expect(await december()).toEqual([
        ['2026-12-21', 4],
        ['2026-12-22', 3],
      ]);
      const seen = await reading.week(readerId, 'America/New_York', after);
      expect(seen.today).toBe('2026-12-21');
    });

    it('헤더의 시간대로 오늘을 정한다', async () => {
      const zone = 'Pacific/Kiritimati';
      const there = dayIn(new Date(), zone);
      const view = await call<ReadingDayView>(
        'post',
        '/reading/days',
        { day: there },
        { zone },
      );
      expect(view).toMatchObject({ day: there, sources: ['button'] });
    });

    it('자정을 넘겨 도착한 어제의 버튼은 어제를 채운다', async () => {
      const view = await reading.markDay(
        readerId,
        '2026-12-21',
        SEOUL,
        undefined,
        after,
      );
      expect(view).toMatchObject({ day: '2026-12-21', sources: ['backfill'] });
    });

    it('예전 서버가 적은 날도 연속으로 이어 센다', async () => {
      const bookId = new Types.ObjectId();
      await logs.insertMany(
        /** 서울 0시로 적은 줄, UTC 0시로 적은 줄 */
        ['2026-12-19T15:00:00Z', '2026-12-21T00:00:00Z'].map((day) => ({
          readerId: owner(),
          bookId,
          day: new Date(day),
          pages: 5,
        })),
      );
      const seen = await reading.week(readerId, SEOUL, after);
      expect(seen).toMatchObject({ streak: 2, daysRead: 2, readDays: 2 });
    });

    it.each([
      ['UTC 0시', '2026-11-30T00:00:00Z', '2026-12-01T00:00:00Z'],
      ['서울 0시', '2026-11-29T15:00:00Z', '2026-11-30T15:00:00Z'],
    ])(
      '%s로 적은 옛 기록은 달이 바뀌는 날에도, 책을 지운 뒤에도 같은 날이다',
      async (_name, last, first) => {
        const { _id } = await addBook();
        await logs.insertMany(
          [last, first].map((day, index) => ({
            readerId: owner(),
            bookId: new Types.ObjectId(_id),
            day: new Date(day),
            pages: index + 1,
          })),
        );
        const readIn = async (month: number) =>
          (await reading.month(readerId, 2026, month))
            .filter((row) => row.read)
            .map((row) => [row.day, row.pages]);
        expect(await readIn(11)).toEqual([['2026-11-30', 1]]);
        expect(await readIn(12)).toEqual([['2026-12-01', 2]]);

        await call('delete', `/books/${_id}`);
        expect(await readIn(11)).toEqual([['2026-11-30', 0]]);
        expect(await readIn(12)).toEqual([['2026-12-01', 0]]);
      },
    );
  });

  describe('고치기와 지우기', () => {
    const yesterday = addDays(today, -1);
    const oldLog = (bookId: string, pages: number) =>
      logs.create({
        readerId: owner(),
        bookId: new Types.ObjectId(bookId),
        day: logDayOf(yesterday),
        pages,
      });
    const yesterdayView = async () => (await week()).days.at(-2)!;

    it('쪽수를 고쳐 어제 기록이 비어도 어제는 읽은 날이다', async () => {
      const book = await addBook();
      await oldLog(book._id, 10);
      await days.db
        .model('Book')
        .updateOne({ _id: book._id }, { currentPage: 10 });
      await call('patch', `/books/${book._id}`, { currentPage: 0 });
      expect(await yesterdayView()).toMatchObject({ pages: 0, read: true });
      expect((await todayView()).read).toBe(false);
    });

    it('책을 지우면 쪽수는 가고 읽은 날은 남는다 — 표시가 없던 옛 기록도', async () => {
      const book = await addBook();
      await oldLog(book._id, 10);
      await call('patch', `/books/${book._id}`, { currentPage: 5 });
      await call('delete', `/books/${book._id}`);
      expect(await yesterdayView()).toMatchObject({ pages: 0, read: true });
      expect(await todayView()).toMatchObject({ pages: 0, read: true });
      expect(await logs.countDocuments({ readerId: owner() })).toBe(0);
    });

    it('문장을 지워도 읽은 날은 남는다', async () => {
      const book = await addBook();
      const { _id } = await call<{ _id: string }>('post', '/sentences', {
        bookId: book._id,
        text: 'A line.',
      });
      await call('delete', `/sentences/${_id}`);
      expect((await todayView()).read).toBe(true);
    });

    it('계정을 지우면 읽은 날도 지운다', async () => {
      await call('post', '/reading/days', { day: today });
      await call('delete', '/readers/me');
      expect(await days.countDocuments({ readerId: owner() })).toBe(0);
    });
  });

  it('로그인하면 같은 날은 하나로 합치고, 다시 합쳐도 같다', async () => {
    const book = await addBook();
    await call('patch', `/books/${book._id}`, { currentPage: 7 });
    await call('post', '/reading/days', { day: today });
    await call('post', '/reading/days', { day: addDays(today, -3) });

    const into = await signUp([
      { provider: 'kakao', providerId: `test-${readerId}` },
    ]);
    await reading.markDay(into, today, SEOUL);
    await app.get(ReaderMergeService).absorb(readerId, into);
    await app.get(ReaderMergeService).absorb(readerId, into);

    const rows = await days
      .find({ readerId: new Types.ObjectId(into) })
      .sort({ day: 1 });
    expect(
      rows.map((row) => [row.day, row.marks.map((m) => m.source).sort()]),
    ).toEqual([
      [addDays(today, -3), ['backfill']],
      [today, ['button', 'pages']],
    ]);
    expect(await days.countDocuments({ readerId: owner() })).toBe(0);
    expect((await reading.week(into, SEOUL)).days.at(-1)!.pages).toBe(7);
  });

  describe('책의 상태', () => {
    const list = async (query: string) =>
      (await call<BookView[]>('get', `/books?${query}`)).map((b) => b._id);

    it('다 읽음·그만 읽기·되돌리기와 목록', async () => {
      const [a, b, c] = [await addBook(), await addBook(), await addBook()];
      await call('patch', `/books/${b._id}`, { pinned: true });
      await call('post', `/books/${a._id}/finish`);
      const stopped = await call<BookView>('post', `/books/${b._id}/stop`);
      expect(stopped).toMatchObject({ status: 'stopped', pinned: false });

      expect(await list('status=finished')).toEqual([a._id]);
      expect(await list('status=stopped')).toEqual([b._id]);
      expect(await list('status=reading')).toEqual([c._id]);
      /** 옛 앱의 조건은 뜻이 그대로다 */
      expect(await list('finished=true')).toEqual([a._id]);
      expect((await list('finished=false')).sort()).toEqual(
        [b._id, c._id].sort(),
      );

      await call('post', `/books/${a._id}/stop`, undefined, { expect: 400 });
      const back = await call<BookView>('post', `/books/${a._id}/resume`);
      expect(back).toMatchObject({ status: 'reading' });
      expect(back.finishedAt).toBeUndefined();
    });

    it('두 번 눌러도 처음 다 읽은 날이 남는다', async () => {
      const { _id } = await addBook();
      const first = await call<BookView>('post', `/books/${_id}/finish`);
      const second = await call<BookView>('post', `/books/${_id}/finish`);
      expect(second.finishedAt).toBe(first.finishedAt);
    });

    it('그만 읽던 책의 진도를 옮기면 다시 읽는 중이다', async () => {
      const { _id } = await addBook();
      await call('post', `/books/${_id}/stop`);
      const book = await call<BookView>('patch', `/books/${_id}`, {
        currentPage: 3,
      });
      expect(book.status).toBe('reading');
    });

    it('다시 읽으면 완독을 남기고 처음부터 — 지난 쪽수는 깎이지 않는다', async () => {
      const { _id } = await addBook();
      await call('patch', `/books/${_id}`, { currentPage: 100 });
      await call('post', `/books/${_id}/finish`);
      await Promise.all([
        call('post', `/books/${_id}/reread`),
        call('post', `/books/${_id}/reread`),
      ]);
      const again = await call<BookView>('post', `/books/${_id}/reread`);
      expect(again).toMatchObject({
        status: 'reading',
        currentPage: 0,
        startPage: 0,
      });
      expect(again.pastReads).toHaveLength(1);

      await call('patch', `/books/${_id}`, { currentPage: 30 });
      await call('patch', `/books/${_id}`, { currentPage: 0 });
      expect((await todayView()).pages).toBe(100);
    });
  });
});
