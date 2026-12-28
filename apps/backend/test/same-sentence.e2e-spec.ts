import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { Ask } from '../src/asks/ask.schema';
import { INTERRUPTED_AFTER_MS } from '../src/asks/asks.service';
import {
  ASK_MODEL,
  ModelUnavailable,
  type AskInput,
  type AskResult,
} from '../src/asks/model/ask-model';
import { Reader } from '../src/readers/reader.schema';
import { SAME_WITHIN_MS } from '../src/sentences/same-sentence';
import { Sentence } from '../src/sentences/sentence.schema';

/** 실제 몽고로 돈다. 로컬이 아니면 멈추고, 만든 독자의 것만 지운다. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';

type Row = { _id: string; favorite?: boolean };
type View = {
  ask: {
    _id: string;
    status: string;
    batchId: string;
    picks: { itemId: string }[];
  };
  sentence: Row;
};

describe('다시 보낸 문장 (e2e)', () => {
  let app: INestApplication<App>;
  let readers: Model<Reader>;
  let sentences: Model<Sentence>;
  let asks: Model<Ask>;
  let readerId: string;
  let token: string;
  let bookId: string;
  const made: string[] = [];

  const answer = jest.fn<Promise<AskResult>, [AskInput]>();
  const answered = ({ sentences }: AskInput) =>
    Promise.resolve({
      cost: 0.0001,
      answer: {
        sentences: sentences.map(({ text, picks }) => ({
          translation: `${text} 번역`,
          picks: picks.map((surface) => ({
            surface,
            term: surface.toLowerCase(),
            meaning: '뜻',
            translationSpan: '',
            usages: [],
          })),
        })),
      },
    });
  const down = () => Promise.reject(new ModelUnavailable('시험'));

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ASK_MODEL)
      .useValue({ ready: true, modelName: 'fake', answer })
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
    readers = app.get(getModelToken(Reader.name));
    sentences = app.get(getModelToken(Sentence.name));
    asks = app.get(getModelToken(Ask.name));
    expect(asks.db.host).toBe('127.0.0.1');
  });

  const signUp = async () => {
    const { id }: { id: string } = await readers.create({
      nickname: '시험 독자',
      accounts: [],
    });
    made.push(id);
    readerId = id;
    token = await app.get(JwtService).signAsync({ sub: id });
    bookId = await addBook();
  };

  async function call<T>(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ): Promise<T> {
    const response = await request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Time-Zone', 'Asia/Seoul')
      .send(body);
    if (response.status >= 300) {
      throw new Error(`${response.status} ${response.text}`);
    }
    return response.body as T;
  }
  const addBook = async () =>
    (
      await call<Row>('post', '/books', {
        title: '시험 책',
        author: '아무개',
        pages: 300,
      })
    )._id;

  const TEXT = 'She brushed it off.';
  const ask = (over: object = {}) =>
    call<View[]>('post', '/asks', {
      bookId,
      page: 12,
      sentences: [{ text: TEXT, picks: ['brushed it off'] }],
      ...over,
    });
  const keep = (over: object = {}) =>
    call<Row>('post', '/sentences', { bookId, text: TEXT, page: 12, ...over });
  const mine = () => ({ readerId: new Types.ObjectId(readerId) });
  const count = async () => [
    await sentences.countDocuments(mine()),
    await asks.countDocuments(mine()),
  ];
  const spent = async () =>
    (await call<{ ratio: number }>('get', '/asks/quota')).ratio;

  beforeEach(async () => {
    answer.mockReset().mockImplementation(answered);
    await signUp();
  });

  afterAll(async () => {
    const ours = {
      readerId: { $in: made.map((id) => new Types.ObjectId(id)) },
    };
    for (const model of Object.values(asks.db.models)) {
      if (model.modelName !== Reader.name) await model.deleteMany(ours);
    }
    await readers.deleteMany({ _id: { $in: made } });
    await app.close();
  });

  describe('묻기', () => {
    it('답을 받은 것을 다시 보내면 그 답이 오고 질문 몫은 그대로다', async () => {
      const [first] = await ask();
      const before = await spent();
      expect(before).toBeGreaterThan(0);
      const again = await ask();
      expect(again).toHaveLength(1);
      expect(again[0].ask).toEqual(first.ask);
      expect(again[0].sentence).toEqual(first.sentence);
      expect(answer).toHaveBeenCalledTimes(1);
      expect(await spent()).toBe(before);
      expect(await count()).toEqual([1, 1]);
    });

    it('질문 몫을 다 썼어도 받은 답은 돌려준다', async () => {
      await ask();
      answer.mockImplementation(async (input) => ({
        ...(await answered(input)),
        cost: 1,
      }));
      await ask({ sentences: [{ text: 'Another.', picks: ['Another'] }] });
      const [again] = await ask();
      expect(again.ask.status).toBe('answered');
      expect(answer).toHaveBeenCalledTimes(2);
    });

    it('모델이 답하는 사이에 다시 보내면 또 묻지 않고 기다리는 질문을 준다', async () => {
      let release = () => {};
      const held = new Promise<void>((done) => (release = done));
      let started = () => {};
      const asking = new Promise<void>((done) => (started = done));
      answer.mockImplementationOnce(async (input) => {
        started();
        await held;
        return answered(input);
      });
      const first = ask();
      await asking;
      const [again] = await ask();
      release();
      const [done] = await first;
      expect(again.ask.status).toBe('pending');
      expect(done.ask).toMatchObject({
        _id: again.ask._id,
        status: 'answered',
      });
      expect(answer).toHaveBeenCalledTimes(1);
      expect(await count()).toEqual([1, 1]);
    });

    it.each(['못 받음', '중간에 끊김'])(
      '답이 없던 질문은 그 질문으로 다시 묻는다 (%s)',
      async (how) => {
        answer.mockImplementation(down);
        const [first] = await ask();
        if (how === '중간에 끊김') {
          await asks.collection.updateOne(
            { _id: new Types.ObjectId(first.ask._id) },
            {
              $unset: { pendingReason: 1 },
              $set: {
                createdAt: new Date(Date.now() - INTERRUPTED_AFTER_MS - 1000),
              },
            },
          );
        }
        answer.mockImplementation(answered);
        const [again] = await ask();
        expect(again.ask).toMatchObject({
          _id: first.ask._id,
          batchId: first.ask.batchId,
          status: 'answered',
        });
        expect(await count()).toEqual([1, 1]);
      },
    );

    it('표현의 차례와 대소문자, 앞뒤 빈칸은 달라도 같다', async () => {
      const picks = ['She', 'brushed it off'];
      await ask({ sentences: [{ text: TEXT, picks }] });
      await ask({
        sentences: [{ text: ` ${TEXT} `, picks: ['brushed it off ', 'she'] }],
      });
      expect(answer).toHaveBeenCalledTimes(1);
      expect(await count()).toEqual([1, 1]);
    });

    it('다른 표현을 고르면 있던 문장에 새 질문을 단다', async () => {
      const [first] = await ask();
      const [other] = await ask({
        sentences: [{ text: TEXT, picks: ['She'] }],
      });
      expect(other.sentence._id).toBe(first.sentence._id);
      expect(other.ask.status).toBe('answered');
      expect(await count()).toEqual([1, 2]);
    });

    it('여러 문장 가운데 답을 못 받은 것과 새 문장만 묻는다', async () => {
      const [a, b, c] = ['One a.', 'Two b.', 'Three c.'].map((text) => ({
        text,
        picks: [text.slice(0, 3)],
      }));
      await ask({ sentences: [a] });
      answer.mockImplementation(down);
      await ask({ sentences: [b] });
      answer.mockReset().mockImplementation(answered);
      const got = await ask({ sentences: [a, b, c] });
      expect(answer.mock.calls[0][0].sentences.map(({ text }) => text)).toEqual(
        [b.text, c.text],
      );
      expect(got.map((view) => view.ask.status)).toEqual(
        Array(3).fill('answered'),
      );
      expect(got[1].ask.batchId).toBe(got[2].ask.batchId);
      expect(got[0].ask.batchId).not.toBe(got[1].ask.batchId);
      expect(await count()).toEqual([3, 3]);
    });

    it('한 번에 같은 글을 둘 보내면 둘이고, 다시 보내도 둘이다', async () => {
      const twice = {
        sentences: [
          { text: TEXT, picks: ['She'] },
          { text: TEXT, picks: ['off'] },
        ],
      };
      const first = await ask(twice);
      const again = await ask(twice);
      expect(again.map((view) => view.ask._id)).toEqual(
        first.map((view) => view.ask._id),
      );
      expect(await count()).toEqual([2, 2]);
    });

    it('문장 화면에서 일부러 다시 물으면 새 답을 받는다', async () => {
      const [first] = await ask();
      const [again] = await call<View[]>('post', '/asks', {
        sentenceId: first.sentence._id,
        picks: ['brushed it off'],
      });
      expect(again.ask._id).not.toBe(first.ask._id);
      expect(answer).toHaveBeenCalledTimes(2);
    });

    it('표현을 지우고 다시 적어 물으면 새 답을 받아 다시 담는다', async () => {
      const both = {
        sentences: [{ text: TEXT, picks: ['She', 'brushed it off'] }],
      };
      const [first] = await ask(both);
      await call('delete', `/items/${first.ask.picks[0].itemId}`);
      const [again] = await ask(both);
      expect(again.sentence._id).toBe(first.sentence._id);
      expect(again.ask._id).not.toBe(first.ask._id);
      const items = await call<unknown[]>('get', '/items');
      expect(items).toHaveLength(2);
    });

    it('묻지 않고 담아 둔 문장을 적어서 물으면 그 문장을 쓰고 하트를 켠다', async () => {
      const kept = await keep();
      const [view] = await ask();
      expect(view.sentence).toMatchObject({ _id: kept._id, favorite: true });
      expect(await count()).toEqual([1, 1]);
    });
  });

  describe('새로 담는 것', () => {
    it.each([
      ['다른 글', { sentences: [{ text: 'She left.', picks: ['left'] }] }],
      ['다른 쪽', { page: 13 }],
      ['쪽수 없음', { page: undefined }],
    ])('%s', async (_name, over) => {
      await ask();
      await ask(over);
      expect(await count()).toEqual([2, 2]);
    });

    it('다른 책', async () => {
      await ask();
      await ask({ bookId: await addBook() });
      expect(await count()).toEqual([2, 2]);
    });

    it('하루가 지난 문장', async () => {
      const [first] = await ask();
      await sentences.collection.updateOne(
        { _id: new Types.ObjectId(first.sentence._id) },
        { $set: { createdAt: new Date(Date.now() - SAME_WITHIN_MS - 1000) } },
      );
      await ask();
      expect(await count()).toEqual([2, 2]);
    });

    it('지운 문장', async () => {
      const [first] = await ask();
      await call('delete', `/sentences/${first.sentence._id}`);
      const [again] = await ask();
      expect(again.sentence._id).not.toBe(first.sentence._id);
      expect(await count()).toEqual([1, 1]);
    });

    it('다른 독자의 문장은 책 번호가 같아도 돌려주지 않는다', async () => {
      const [first] = await ask();
      const kept = await keep({ text: 'Kept.' });
      await signUp();
      /** 있을 수 없는 일이지만, 책만으로 찾지 않는 것을 본다 */
      const own = new Types.ObjectId(bookId);
      const others = { $in: [first.sentence._id, kept._id] };
      await sentences.updateMany({ _id: others }, { bookId: own });
      const [view] = await ask();
      expect(view.sentence._id).not.toBe(first.sentence._id);
      expect((await keep({ text: 'Kept.' }))._id).not.toBe(kept._id);
      expect(await count()).toEqual([2, 1]);
    });
  });

  it('쪽수 없는 문장끼리는 같다', async () => {
    await ask({ page: undefined });
    await ask({ page: undefined });
    expect(await count()).toEqual([1, 1]);
  });

  describe('문장만 담기', () => {
    it('다시 보내면 앞서 담은 문장을 준다', async () => {
      const first = await keep();
      expect(await keep()).toEqual(first);
      expect(await count()).toEqual([1, 0]);
    });

    it('익명 독자가 마지막 자리를 채운 요청을 다시 보내도 거절하지 않는다', async () => {
      const texts = ['a1', 'a2', 'a3', 'a4', 'a5'];
      for (const text of texts) await keep({ text });
      await expect(keep({ text: 'a5' })).resolves.toBeDefined();
      await expect(keep({ text: 'a6' })).rejects.toThrow('403');
      expect(await count()).toEqual([5, 0]);
    });

    it('물어본 문장은 돌려주지 않고 새로 담는다', async () => {
      const [asked] = await ask();
      expect((await keep())._id).not.toBe(asked.sentence._id);
      expect(await count()).toEqual([2, 1]);
    });
  });
});
