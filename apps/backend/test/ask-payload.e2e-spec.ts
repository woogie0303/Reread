import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ASK_MODEL } from '../src/asks/model/ask-model';
import { CloudflareModel } from '../src/asks/model/cloudflare.model';
import { AccountDeletionService } from '../src/readers/account-deletion.service';
import { Reader } from '../src/readers/reader.schema';

/** 실제 몽고로 돈다. 로컬이 아니면 멈추고, 만든 독자의 것만 지운다. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';

/** 진짜 어댑터에 가짜 통신만 끼워, 요청이 밖으로 나가는 꼴 그대로 본다 */
describe('AI로 나가는 요청 (e2e)', () => {
  let app: INestApplication<App>;
  let readerId: string;
  let token: string;
  let bookId: string;
  const sent: string[] = [];
  const replies: (() => Response)[] = [];

  const down = () => new Response('{}', { status: 500 });
  const answered = () =>
    new Response(
      JSON.stringify({
        result: {
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: {
                  sentences: [
                    {
                      translation: '그녀는 대수롭지 않게 넘겼다.',
                      picks: [
                        {
                          surface: 'brushed it off',
                          term: 'brush it off',
                          meaning: '대수롭지 않게 넘기다',
                        },
                      ],
                    },
                  ],
                },
              },
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        },
      }),
    );

  beforeAll(async () => {
    const config = { get: () => '시험' } as unknown as ConfigService;
    const model = new CloudflareModel(config, (_url, init) => {
      sent.push(init?.body as string);
      return Promise.resolve((replies.shift() ?? down)());
    });
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ASK_MODEL)
      .useValue(model)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.listen(0, '127.0.0.1');

    const readers = app.get<Model<Reader>>(getModelToken(Reader.name));
    expect(readers.db.host).toBe('127.0.0.1');
    readerId = (await readers.create({ nickname: '시험 독자', accounts: [] }))
      .id;
    token = await app.get(JwtService).signAsync({ sub: readerId });
    const book = await post<{ _id: string }>('/books', {
      title: '비밀 제목',
      author: '비밀 저자',
      pages: 9999,
    });
    bookId = book._id;
  });

  afterAll(async () => {
    if (readerId) await app.get(AccountDeletionService).remove(readerId);
    await app.close();
  });

  async function post<T>(path: string, body?: object): Promise<T> {
    const response = await request(app.getHttpServer())
      .post(`/api${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    if (response.status >= 300) throw new Error(response.text);
    return response.body as T;
  }

  it('묻기, 다시 묻기, 담아 둔 문장으로 묻기 모두 제목·저자·쪽수를 싣지 않는다', async () => {
    type View = {
      ask: { _id: string; status: string };
      sentence: { _id: string };
    };
    const picks = ['brushed it off'];

    replies.push(down, answered, answered);
    const [first] = await post<View[]>('/asks', {
      bookId,
      page: 9173,
      sentences: [{ text: 'She brushed it off.', picks }],
    });
    expect(first.ask.status).toBe('pending');
    const again = await post<View>(`/asks/${first.ask._id}/resolve`);
    expect(again.ask.status).toBe('answered');
    await post('/asks', { sentenceId: first.sentence._id, picks });

    expect(sent).toHaveLength(3);
    /** 이미 받은 번역은 함께 간다 */
    expect(sent[2]).toContain('그녀는 대수롭지 않게 넘겼다.');
    for (const body of sent) {
      expect(body).toContain('She brushed it off.');
      expect(body).not.toMatch(/비밀 제목|비밀 저자|9173|9999|출처:/);
      expect(body).not.toContain(bookId);
      expect(body).not.toContain(readerId);
    }
  });
});
