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
import { Reader } from '../src/readers/reader.schema';
import {
  ReadingDay,
  type ReadingSource,
} from '../src/reading/reading-day.schema';
import { logDayOf, ReadingLog } from '../src/reading/reading-log.schema';
import type { ReadingDayView } from '../src/reading/reading.service';

/** 실제 몽고로 돈다. 로컬이 아니면 멈추고, 만든 독자의 것만 지운다. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';

type BookView = { _id: string; title: string; coverArt?: number };

describe('마당 (e2e)', () => {
  let app: INestApplication<App>;
  let readers: Model<Reader>;
  let books: Model<Book>;
  let days: Model<ReadingDay>;
  let logs: Model<ReadingLog>;
  let readerId: string;
  let token: string;
  const made: string[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    readers = app.get(getModelToken(Reader.name));
    books = app.get(getModelToken(Book.name));
    days = app.get(getModelToken(ReadingDay.name));
    logs = app.get(getModelToken(ReadingLog.name));
    expect(books.db.host).toBe('127.0.0.1');
    await days.init();
  });

  const signUp = async (accounts: object[] = []) => {
    const { id }: { id: string } = await readers.create({
      nickname: '시험 독자',
      accounts,
    });
    made.push(id);
    return id;
  };

  beforeEach(async () => {
    readerId = await signUp();
    token = await app.get(JwtService).signAsync({ sub: readerId });
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    const mine = {
      readerId: { $in: made.map((id) => new Types.ObjectId(id)) },
    };
    await books.deleteMany(mine);
    await days.deleteMany(mine);
    await logs.deleteMany(mine);
    await readers.deleteMany({ _id: { $in: made } });
    await app.close();
  });

  async function call<T>(
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
    status?: number,
  ): Promise<T> {
    const sent = request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${token}`);
    const response = await (body ? sent.send(body) : sent);
    if (status ? response.status !== status : response.status >= 300) {
      throw new Error(`${path}: ${response.status} ${response.text}`);
    }
    return response.body as T;
  }
  const add = (title: string, extra: object = {}) =>
    call<BookView>('post', '/books', { title, author: '누구', ...extra });
  const list = (query = '') => call<BookView[]>('get', `/books${query}`);
  const pairs = (shelf: BookView[]) =>
    new Set(shelf.map(({ coverArt }) => Math.floor(coverArt! / 36)));
  const owner = () => new Types.ObjectId(readerId);
  /** 번호가 생기기 전의 책 */
  const forget = () =>
    books.updateMany(
      { readerId: owner() },
      { $unset: { coverArt: 1 } },
      { timestamps: false },
    );

  describe('그림 표지의 번호', () => {
    it('앱이 번호를 보내지 않아도 더할 때 정해지고, 고쳐도 그대로다', async () => {
      const book = await add('데미안', { author: '헤르만 헤세' });
      expect(book.coverArt).toBe(980);
      const fixed = await call<BookView>('patch', `/books/${book._id}`, {
        title: '다른 이름',
        genre: '소설',
      });
      expect(fixed.coverArt).toBe(980);
      expect((await list())[0].coverArt).toBe(980);
      await call('patch', `/books/${book._id}`, { coverArt: 1 }, 400);
    });

    it('동시에 더해도 모두 번호가 있고 다시 봐도 같다', async () => {
      await Promise.all(Array.from({ length: 12 }, (_, i) => add(`책 ${i}`)));
      const shelf = await list();
      expect(shelf).toHaveLength(12);
      expect(shelf.every((book) => book.coverArt !== undefined)).toBe(true);
      expect(await list()).toEqual(shelf);
    });

    it('번호가 없던 책은 목록을 볼 때 채운다 — 동시에, 일부만 봐도', async () => {
      for (let i = 0; i < 6; i++) await add(`책 ${i}`);
      const before = await list();
      await forget();
      const raw = await books.find({ readerId: owner() }).lean();
      const seen = await Promise.all([
        list(),
        list('?status=reading'),
        list('?finished=false'),
      ]);
      for (const shelf of seen) expect(shelf).toEqual(before);
      expect(pairs(before).size).toBe(6);
      /** 고친 시각은 움직이지 않는다 */
      const after = await books.find({ readerId: owner() }).lean();
      expect(after.map((book) => ({ ...book, coverArt: 0 }))).toEqual(
        raw.map((book) => ({ ...book, coverArt: 0 })),
      );
    });

    it('번호를 못 정해도 책은 담기고 보인다', async () => {
      const broken = jest
        .spyOn(books, 'bulkWrite')
        .mockRejectedValue(new Error('시험'));
      expect((await add('책')).coverArt).toBeUndefined();
      expect(await list()).toHaveLength(1);
      broken.mockRestore();
      expect((await list())[0].coverArt).toBeDefined();
    });

    it('담은 뒤 다시 읽지 못해도 담은 책을 돌려준다', async () => {
      const broken = jest
        .spyOn(books, 'findOne')
        .mockImplementation(() => Promise.reject(new Error('시험')) as never);
      const book = await add('책');
      expect(broken).toHaveBeenCalled();
      broken.mockRestore();
      expect(book).toMatchObject({ title: '책', status: 'reading' });
      expect((await list()).map(({ _id }) => _id)).toEqual([book._id]);
    });

    it('번호를 채운 뒤 다시 읽지 못해도 목록은 나온다', async () => {
      const book = await add('책');
      await forget();
      const find = books.find.bind(books);
      let calls = 0;
      /** 목록 읽기, 책장 전체 읽기, 다시 읽기 가운데 마지막만 실패한다 */
      const broken = jest.spyOn(books, 'find').mockImplementation(((
        ...args: Parameters<typeof find>
      ) => {
        calls += 1;
        if (calls === 3) throw new Error('시험');
        return find(...args);
      }) as never);
      const shelf = await list();
      expect(calls).toBe(3);
      broken.mockRestore();
      expect(shelf.map(({ _id }) => _id)).toEqual([book._id]);
      expect((await list())[0].coverArt).toBe(book.coverArt);
    });

    it('로그인해 합쳐도 번호가 따라가고, 새 책은 합친 책장을 본다', async () => {
      const mine = [await add('가'), await add('나')];
      const into = await signUp([
        { provider: 'kakao', providerId: `test-${readerId}` },
      ]);
      await app.get(ReaderMergeService).absorb(readerId, into);
      readerId = into;
      token = await app.get(JwtService).signAsync({ sub: into });
      const moved = await list();
      expect(new Set(moved.map((book) => book.coverArt))).toEqual(
        new Set(mine.map((book) => book.coverArt)),
      );
      expect(pairs([...moved, await add('다')]).size).toBe(3);
    });
  });

  it('null도 없는 번호로 보고, 0은 그대로 둔다', async () => {
    const [zero, none] = [await add('가'), await add('나')];
    await books.updateOne({ _id: zero._id }, { $set: { coverArt: 0 } });
    await books.collection.updateOne(
      { _id: new Types.ObjectId(none._id) },
      { $set: { coverArt: null } },
    );
    const shelf = await list();
    expect(shelf.find(({ _id }) => _id === zero._id)!.coverArt).toBe(0);
    expect(shelf.find(({ _id }) => _id === none._id)!.coverArt).toBe(
      none.coverArt,
    );
  });

  it('일부만 달라고 해도 책 전체를 보고 고른다', async () => {
    const done = await add('가');
    await add('나');
    await call('post', `/books/${done._id}/finish`);
    const before = await list();
    await forget();
    expect(await list('?status=reading')).toEqual([before[0]]);
    expect(await list()).toEqual(before);
  });

  describe('가장 최근에 읽은 서른 날', () => {
    const recent = () => call<ReadingDayView[]>('get', '/reading/recent');
    const read = async (day: string, how: 'mark' | 'pages') =>
      how === 'mark'
        ? days.create({
            readerId: owner(),
            day,
            marks: [{ source: 'button', recordedAt: new Date() }],
          })
        : logs.create({
            readerId: owner(),
            bookId: new Types.ObjectId(),
            day: logDayOf(day),
            pages: 3,
          });

    it('해가 바뀌어도, 여러 해에 흩어져도 서른 날이고 한 해치와 같은 값이다', async () => {
      /** 세 해에 열한 날씩 서른세 날 — 쪽수와 표시가 번갈아 있다 */
      const all = ['2021', '2023', '2024'].flatMap((y) =>
        Array.from({ length: 11 }, (_, i) =>
          i === 10 ? `${y}-12-31` : `${y}-01-${String(i + 1).padStart(2, '0')}`,
        ),
      );
      for (const [i, day] of all.entries()) {
        await read(day, i % 2 ? 'mark' : 'pages');
      }
      /** 한 날에 둘 다 있어도 하루다 */
      await read('2024-12-31', 'mark');
      /** 취소한 날과 0쪽은 읽은 날이 아니다 */
      await days.create({ readerId: owner(), day: '2024-06-01', marks: [] });
      await logs.create({
        readerId: owner(),
        bookId: new Types.ObjectId(),
        day: logDayOf('2024-06-02'),
        pages: 0,
      });

      const got = await recent();
      expect(got.map(({ day }) => day)).toEqual(all.slice(-30));
      expect(got.at(-1)).toMatchObject({
        pages: 3,
        read: true,
        sources: ['pages', 'button'],
      });
      const years = await Promise.all(
        [2021, 2023, 2024].map((y) =>
          call<ReadingDayView[]>('get', `/reading/year?year=${y}`),
        ),
      );
      expect(got).toEqual(years.flat().slice(-30));
    });

    it('읽은 날이 없으면 비어 있다', async () => {
      expect(await recent()).toEqual([]);
    });
  });

  describe('한 해의 읽은 날', () => {
    const year = (value: number | string, status?: number) =>
      call<ReadingDayView[]>(
        'get',
        `/reading/year?year=${value}`,
        undefined,
        status,
      );

    it('읽은 날만 날짜순으로, 달마다 받은 것과 같게 준다', async () => {
      const mark = (day: string, sources: ReadingSource[]) =>
        days.create({
          readerId: owner(),
          day,
          marks: sources.map((source) => ({ source, recordedAt: new Date() })),
        });
      await mark('2024-12-31', ['button']);
      await mark('2023-12-31', ['button']);
      await mark('2025-01-01', ['button']);
      await mark('2024-02-29', ['sentence', 'backfill']);
      /** 취소해서 빈 날 */
      await mark('2024-05-05', []);
      /** 표시가 생기기 전의 쪽수 기록 */
      await logs.create({
        readerId: owner(),
        bookId: new Types.ObjectId(),
        day: logDayOf('2024-01-01'),
        pages: 12,
      });
      const got = await year(2024);
      expect(got).toEqual([
        {
          day: '2024-01-01',
          date: '2024-01-01T12:00:00.000Z',
          pages: 12,
          read: true,
          sources: ['pages'],
        },
        expect.objectContaining({
          day: '2024-02-29',
          pages: 0,
          sources: ['sentence', 'backfill'],
        }),
        expect.objectContaining({ day: '2024-12-31', sources: ['button'] }),
      ]);
      const months = await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          call<ReadingDayView[]>(
            'get',
            `/reading/days?year=2024&month=${i + 1}`,
          ),
        ),
      );
      expect(months.flat().filter((day) => day.read)).toEqual(got);
    });

    it('기록이 없으면 비어 있고, 틀린 해는 400이다', async () => {
      expect(await year(2024)).toEqual([]);
      await year('abc', 400);
      await year(1999, 400);
      await call('get', '/reading/year', undefined, 400);
    });
  });
});
