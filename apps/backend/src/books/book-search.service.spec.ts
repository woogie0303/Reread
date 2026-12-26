import type { ConfigService } from '@nestjs/config';
import { BookSearchService } from './book-search.service';

describe('BookSearchService', () => {
  let answers: jest.SpyInstance;
  let service: BookSearchService;

  const reply = (status: number, body: object) =>
    answers.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(body), { status })),
    );
  /** Open Library가 'the'에 실제로 준 답(2026-12-24) */
  const refused = {
    detail: [
      {
        type: 'value_error',
        loc: ['query', 'q'],
        msg: "Value error, ('Invalid query; the following queries are not allowed: the',)",
      },
    ],
  };
  const failure = (q: string) =>
    service.search(q).then(
      () => {
        throw new Error('막히지 않았다');
      },
      (error: { getStatus(): number; getResponse(): unknown }) => ({
        status: error.getStatus(),
        body: error.getResponse(),
      }),
    );
  const tooBroad = {
    status: 422,
    body: { reason: 'too-broad', message: '제목을 조금 더 적어 주세요.' },
  };

  beforeEach(() => {
    answers = jest.spyOn(globalThis, 'fetch');
    service = new BookSearchService({
      get: (key: string) => (key === 'KAKAO_CLIENT_ID' ? 'key' : undefined),
    } as unknown as ConfigService);
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(['the', 'The', ' the '])(
    "'%s'는 묻지 않고 너무 넓다고 답한다",
    async (q) => {
      expect(await failure(q)).toMatchObject(tooBroad);
      expect(answers).not.toHaveBeenCalled();
    },
  );

  it('모르던 말이라도 받지 않는다고 하면 너무 넓다고 답하고, 그 답은 기억하지 않는다', async () => {
    reply(422, refused);
    expect(await failure('and')).toMatchObject(tooBroad);
    reply(200, { docs: [{ title: 'And' }] });
    expect(await service.search('and')).toMatchObject([{ title: 'And' }]);
  });

  it.each(['Them', 'She', 'You', 'the great gatsby'])(
    "흔한 말이 제목인 '%s'는 그대로 찾는다",
    async (q) => {
      reply(200, { docs: [{ title: q }] });
      expect(await service.search(q)).toMatchObject([{ title: q }]);
    },
  );

  it.each([
    [503, { detail: 'Search is temporarily unavailable.' }],
    [500, refused],
    [422, { detail: 'something else' }],
  ])('%d로 막히면 지금처럼 503이다', async (status, body) => {
    reply(status, body);
    expect(await failure('middlemarch')).toMatchObject({ status: 503 });
  });

  it('두 글자까지는 지금처럼 빈 목록이다', async () => {
    expect(await service.search('It')).toEqual([]);
    expect(answers).not.toHaveBeenCalled();
  });
});
