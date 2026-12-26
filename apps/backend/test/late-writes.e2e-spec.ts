import { Logger, ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { Ask } from '../src/asks/ask.schema';
import {
  ASK_MODEL,
  ModelUnavailable,
  type AskInput,
  type AskResult,
} from '../src/asks/model/ask-model';
import { ReaderMergeService } from '../src/auth/reader-merge.service';
import { Book } from '../src/books/book.schema';
import { dayIn } from '../src/common/time-zone';
import { Garden } from '../src/garden/garden.schema';
import { LexicalItem } from '../src/items/lexical-item.schema';
import { AccountDeletionService } from '../src/readers/account-deletion.service';
import { Departures } from '../src/readers/departures';
import { Reader } from '../src/readers/reader.schema';
import { ReadingDay } from '../src/reading/reading-day.schema';
import { ReadingLog } from '../src/reading/reading-log.schema';
import { Sentence } from '../src/sentences/sentence.schema';

/** 실제 몽고로 돈다. 로컬이 아니면 멈추고, 만든 독자의 것만 지운다. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';
process.env.FEATURE_GARDEN = 'true';

const SEOUL = 'Asia/Seoul';
const TEXT = 'She brushed it off.';

describe('독자가 사라지는 사이의 저장 (e2e)', () => {
  let app: INestApplication<App>;
  let models: Record<
    | 'readers'
    | 'books'
    | 'sentences'
    | 'asks'
    | 'items'
    | 'days'
    | 'logs'
    | 'gardens',
    Model<any>
  >;
  let readerId: string;
  let token: string;
  let bookId: string;
  let sentenceId: string;
  const made: string[] = [];
  const today = dayIn(new Date(), SEOUL);

  const answer = jest.fn<Promise<AskResult>, [AskInput]>();
  beforeEach(() =>
    answer.mockReset().mockRejectedValue(new ModelUnavailable('시험')),
  );

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ASK_MODEL)
      .useValue({
        modelName: 'fake',
        answer,
      })
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    const get = (name: string) => app.get<Model<any>>(getModelToken(name));
    models = {
      readers: get(Reader.name),
      books: get(Book.name),
      sentences: get(Sentence.name),
      asks: get(Ask.name),
      items: get(LexicalItem.name),
      days: get(ReadingDay.name),
      logs: get(ReadingLog.name),
      gardens: get(Garden.name),
    };
    expect(models.books.db.host).toBe('127.0.0.1');
    await Promise.all(Object.values(models).map((model) => model.init()));
  });

  const signUp = async (accounts: object[] = []) => {
    const { id } = (await models.readers.create({
      nickname: '시험 독자',
      accounts,
    })) as { id: string };
    made.push(id);
    return id;
  };
  const account = () =>
    signUp([
      { provider: 'kakao', providerId: `test-${String(new Types.ObjectId())}` },
    ]);
  const send = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) => {
    const sent = request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Time-Zone', SEOUL);
    return body ? sent.send(body) : sent;
  };
  const create = async (path: string, body: object) =>
    ((await send('post', path, body).expect(201)).body as { _id: string })._id;

  /** 책 한 권과 문장 하나가 있는 독자. 읽은 날과 쪽수는 비워 둔다. */
  const begin = async (id: string) => {
    readerId = id;
    token = await app.get(JwtService).signAsync({ sub: id });
    bookId = await create('/books', { title: '책', author: '나', pages: 300 });
    sentenceId = await create('/sentences', { bookId, text: 'First.' });
    await models.days.deleteMany({ readerId: new Types.ObjectId(id) });
  };

  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    const mine = {
      readerId: { $in: made.map((id) => new Types.ObjectId(id)) },
    };
    for (const model of Object.values(models.books.db.models)) {
      if (model.modelName !== Reader.name) await model.deleteMany(mine);
    }
    await models.readers.deleteMany({ _id: { $in: made } });
    await app.close();
  });

  /** 독자의 것이 남은 컬렉션과 그 수 */
  const left = async (id = readerId) => {
    const found: Record<string, number> = {};
    for (const [name, model] of Object.entries(models.books.db.models)) {
      if (!model.schema.path('readerId')) continue;
      const count = await model.countDocuments({
        readerId: new Types.ObjectId(id),
      });
      if (count) found[name] = count;
    }
    return found;
  };
  /** 저장하기 바로 전에 `cutIn`이 끝까지 간다 */
  const justBefore = (
    name: keyof typeof models,
    method: string,
    cutIn: () => Promise<unknown>,
  ) => {
    const target = models[name] as unknown as Record<
      string,
      (...args: unknown[]) => unknown
    >;
    const real = target[method].bind(target);
    const cut = jest.fn(cutIn);
    jest.spyOn(target, method).mockImplementationOnce(async (...args) => {
      await cut();
      return real(...args);
    });
    return cut;
  };

  type Write = [
    name: string,
    model: keyof typeof models,
    method: string,
    run: () => Promise<unknown>,
    /** 합쳐진 계정에 있어야 하는 것 */
    kept: object,
  ];
  const writes: Write[] = [
    [
      '책',
      'books',
      'create',
      () => send('post', '/books', { title: '새 책', author: '나' }),
      { Book: 2, Sentence: 1 },
    ],
    [
      '문장',
      'sentences',
      'create',
      () => send('post', '/sentences', { bookId, text: TEXT }),
      { Book: 1, Sentence: 2, ReadingDay: 1 },
    ],
    [
      '질문',
      'asks',
      'create',
      () =>
        send('post', '/asks', {
          bookId,
          sentences: [{ text: TEXT, picks: ['off'] }],
        }),
      { Book: 1, Sentence: 2, Ask: 1, ReadingDay: 1 },
    ],
    [
      '담은 표현',
      'items',
      'create',
      () => send('post', '/items', { term: 'off', meaning: '뜻', sentenceId }),
      { Book: 1, Sentence: 1, LexicalItem: 1 },
    ],
    [
      '읽은 날',
      'days',
      'updateOne',
      () => send('post', '/reading/days', { day: today }),
      { Book: 1, Sentence: 1, ReadingDay: 1 },
    ],
    [
      '쪽수',
      'logs',
      'updateOne',
      () => send('patch', `/books/${bookId}`, { currentPage: 5 }),
      { Book: 1, Sentence: 1, ReadingDay: 1, ReadingLog: 1 },
    ],
    [
      '마당',
      'gardens',
      'create',
      () => send('patch', '/garden/shelf', { x: 3, z: 1, turn: 0 }),
      { Book: 1, Sentence: 1, Garden: 1 },
    ],
  ];

  describe.each(writes)('%s', (_name, model, method, run, kept) => {
    it.each([
      ['로그인한 독자', account],
      ['익명 독자', signUp],
    ])('%s가 계정을 지웠으면 남기지 않는다', async (_who, join) => {
      await begin(await join());
      const cut = justBefore(model, method, () =>
        app.get(AccountDeletionService).remove(readerId),
      );
      await run();
      expect(cut).toHaveBeenCalledTimes(1);
      expect(await left()).toEqual({});
    });

    it('로그인한 계정에 합쳐졌으면 그 계정으로 옮긴다', async () => {
      await begin(await signUp());
      const into = await account();
      const cut = justBefore(model, method, () =>
        app.get(ReaderMergeService).absorb(readerId, into),
      );
      await run();
      expect(cut).toHaveBeenCalledTimes(1);
      expect(await left()).toEqual({});
      expect(await left(into)).toEqual(kept);
    });

    it('익명 독자가 왜 사라졌는지 모르면 지우지 않는다', async () => {
      await begin(await signUp());
      const warn = jest.spyOn(Logger.prototype, 'warn').mockReturnValue();
      const cut = justBefore(model, method, () =>
        models.readers.deleteOne({ _id: readerId }).exec(),
      );
      await run();
      expect(cut).toHaveBeenCalledTimes(1);
      expect(await left()).toEqual(kept);
      expect(warn.mock.calls.flat().join()).not.toContain(readerId);
    });

    it('독자가 있는지 DB가 답하지 못하면 지우지 않고, 요청은 그대로 성공한다', async () => {
      await begin(await account());
      const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
      const sweep = jest.spyOn(
        app.get(AccountDeletionService),
        'sweepLeftovers',
      );
      jest.spyOn(models.readers, 'exists').mockImplementation(
        () =>
          ({
            read: () => Promise.reject(new Error(`시간 초과 ${readerId}`)),
          }) as never,
      );
      const { status } = (await run()) as { status: number };
      expect(status).toBeLessThan(300);
      expect(sweep).not.toHaveBeenCalled();
      expect(await left()).toEqual(kept);
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.calls.flat().join()).not.toContain(readerId);
    });
  });

  describe('답을 기다리는 사이', () => {
    const terms = ['brush off', 'she'];
    const ask = async (path = '/asks') => {
      const response = await send(
        'post',
        path,
        path === '/asks'
          ? { bookId, sentences: [{ text: TEXT, picks: ['off', 'She'] }] }
          : undefined,
      );
      return response;
    };
    /** 모델이 답하는 사이 `meanwhile`이 끝까지 간다 */
    const answerAfter = (meanwhile: () => Promise<unknown>) =>
      answer.mockImplementationOnce(async ({ sentences }) => {
        await meanwhile();
        return {
          cost: 0.0001,
          answer: {
            sentences: sentences.map(({ picks }) => ({
              translation: '번역',
              picks: picks.map((surface, i) => ({
                surface,
                term: terms[i],
                meaning: '새 뜻',
                translationSpan: '',
                usages: [],
              })),
            })),
          },
        };
      });
    const mergeInto = (into: string) => () =>
      app.get(ReaderMergeService).absorb(readerId, into);
    const drawer = (id: string) =>
      app
        .get<Model<LexicalItem>>(getModelToken(LexicalItem.name))
        .find({ readerId: new Types.ObjectId(id) })
        .sort({ term: 1 });
    /** 질문이 가리키는 표현이 모두 그 계정의 서랍에 있는지 */
    const expectKept = async (into: string) => {
      const items = await drawer(into);
      expect(items.map(({ term }) => term)).toEqual(terms);
      const [asked] = await app
        .get<Model<Ask>>(getModelToken(Ask.name))
        .find({ readerId: new Types.ObjectId(into) });
      expect(asked.status).toBe('answered');
      expect(asked.picks.map(({ itemId }) => String(itemId))).toEqual(
        items.map(({ id }) => id),
      );
      for (const { encounters } of items) {
        const met = encounters.filter(({ sentenceId }) =>
          sentenceId.equals(asked.sentenceId),
        );
        expect(met).toHaveLength(1);
      }
      expect(await left()).toEqual({});
      return items;
    };
    /** 계정에 이미 담아 둔 같은 표현 */
    const already = (into: string) =>
      models.items.create({
        readerId: new Types.ObjectId(into),
        term: terms[0],
        meaning: '원래 뜻',
        encounters: [{ sentenceId: new Types.ObjectId(), savedAt: new Date() }],
      });

    it.each(['없으면', '있으면'])(
      '로그인하면 고른 표현이 그 계정에 담긴다 — 같은 표현이 이미 %s',
      async (same) => {
        await begin(await signUp());
        const into = await account();
        if (same === '있으면') await already(into);
        const error = jest.spyOn(Logger.prototype, 'error');
        answerAfter(mergeInto(into));
        await ask().then(({ status }) => expect(status).toBe(201));
        const [first] = await expectKept(into);
        expect(first.encounters).toHaveLength(same === '있으면' ? 2 : 1);
        expect(first.meaning).toBe(same === '있으면' ? '원래 뜻' : '새 뜻');
        expect(error).not.toHaveBeenCalled();
      },
    );

    it.each([0, 1])(
      '표현을 %i개 담은 뒤 로그인해도 모두 한 번씩 담긴다',
      async (done) => {
        await begin(await signUp());
        const into = await account();
        await already(into);
        answerAfter(() => Promise.resolve());
        const real = models.items.create.bind(models.items);
        let calls = 0;
        jest.spyOn(models.items, 'create').mockImplementation((async (
          doc: object,
        ) => {
          if (calls++ === done) await mergeInto(into)();
          return (await real(doc)) as unknown;
        }) as never);
        await ask().then(({ status }) => expect(status).toBe(201));
        const [first] = await expectKept(into);
        expect(first.encounters).toHaveLength(2);
      },
    );

    it('기다리던 질문을 다시 물을 때도 그 계정에 담긴다', async () => {
      await begin(await signUp());
      const into = await account();
      const [{ ask: waiting }] = (await ask()).body as {
        ask: { _id: string };
      }[];
      answerAfter(mergeInto(into));
      const { status } = await ask(`/asks/${waiting._id}/resolve`);
      expect(status).toBeLessThan(300);
      await expectKept(into);
    });

    it('계정을 지우면 아무것도 남지 않는다', async () => {
      await begin(await account());
      jest.spyOn(Logger.prototype, 'error').mockReturnValue();
      answerAfter(() => app.get(AccountDeletionService).remove(readerId));
      await ask();
      expect(await left()).toEqual({});
    });
  });

  it('생각은 지워졌거나 옮겨 간 문장에 달리지 않고, 못 달았다고 답한다', async () => {
    await begin(await signUp());
    const into = await account();
    justBefore('sentences', 'findOneAndUpdate', () =>
      app.get(ReaderMergeService).absorb(readerId, into),
    );
    await send('post', `/sentences/${sentenceId}/thoughts`, {
      text: '생각',
    }).expect(404);
    expect(await left(into)).toEqual({ Book: 1, Sentence: 1 });
  });

  it('도중에 실패한 요청이 적은 것도 남기지 않는다', async () => {
    await begin(await account());
    jest.spyOn(Logger.prototype, 'error').mockReturnValue();
    justBefore('asks', 'create', async () => {
      await app.get(AccountDeletionService).remove(readerId);
      await models.sentences.create({
        readerId: new Types.ObjectId(readerId),
        bookId: new Types.ObjectId(bookId),
        text: TEXT,
      });
      throw new Error('질문을 적지 못함');
    });
    await send('post', '/asks', {
      bookId,
      sentences: [{ text: TEXT, picks: ['off'] }],
    }).expect(500);
    expect(await left()).toEqual({});
  });

  it('같은 책의 같은 날 쪽수가 이미 옮겨 갔으면 더하고, 함께 여러 번 옮겨도 한 번만 더한다', async () => {
    await begin(await signUp());
    await send('patch', `/books/${bookId}`, { currentPage: 5 }).expect(200);
    const into = await account();
    const merge = app.get(ReaderMergeService);
    await merge.absorb(readerId, into);
    const logs = app.get<Model<ReadingLog>>(getModelToken(ReadingLog.name));
    const theirs = { readerId: new Types.ObjectId(into) };
    const [log] = await logs.find(theirs);
    await models.logs.create({
      readerId: new Types.ObjectId(readerId),
      bookId: new Types.ObjectId(bookId),
      day: log.day,
      pages: 7,
    });
    await Promise.all(
      Array.from({ length: 5 }, () => merge.moveLeftovers(readerId, into)),
    );
    const after = await logs.find(theirs);
    expect(after.map(({ pages }) => pages)).toEqual([12]);
    expect(await left()).toEqual({});
  });

  it('늦게 담은 표현을 둘이 함께 옮겨도 잃지 않는다', async () => {
    await begin(await signUp());
    const into = await account();
    const merge = app.get(ReaderMergeService);
    await merge.absorb(readerId, into);
    await models.items.create({
      readerId: new Types.ObjectId(readerId),
      term: 'off',
      meaning: '뜻',
      encounters: [
        { sentenceId: new Types.ObjectId(sentenceId), savedAt: new Date() },
      ],
    });
    /** 한쪽이 옮길 표현을 읽은 뒤, 겹치는 것을 찾기 전에 다른 쪽이 다 옮긴다 */
    const cut = justBefore('items', 'findOne', () =>
      merge.moveLeftovers(readerId, into),
    );
    await merge.moveLeftovers(readerId, into);
    expect(cut).toHaveBeenCalledTimes(1);
    expect(await left(into)).toMatchObject({ LexicalItem: 1 });
    expect(await left()).toEqual({});
  });

  it('옮겨 간 뒤 받은 계정까지 지웠으면 남기지 않는다', async () => {
    await begin(await signUp());
    const into = await account();
    justBefore('sentences', 'create', async () => {
      await app.get(ReaderMergeService).absorb(readerId, into);
      await app.get(AccountDeletionService).remove(into);
    });
    await send('post', '/sentences', { bookId, text: TEXT });
    expect([await left(), await left(into)]).toEqual([{}, {}]);
  });

  it('독자가 그대로 있으면 아무것도 옮기거나 지우지 않는다', async () => {
    await begin(await account());
    const sweep = jest.spyOn(app.get(AccountDeletionService), 'sweepLeftovers');
    const move = jest.spyOn(app.get(ReaderMergeService), 'moveLeftovers');
    await send('post', '/sentences', { bookId, text: TEXT }).expect(201);
    expect(sweep).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
    expect(app.get(Departures).of(readerId)).toBeUndefined();
  });
});
