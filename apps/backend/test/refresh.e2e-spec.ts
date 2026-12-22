import { ValidationPipe } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import type { Model } from 'mongoose';
import { Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AuthService, type SignInResult } from '../src/auth/auth.service';
import { RefreshToken } from '../src/auth/schemas/refresh-token.schema';
import { TokenService, type IssuedTokens } from '../src/auth/token.service';
import { Reader } from '../src/readers/reader.schema';

/**
 * 토큰 재발급의 답이 앱에 닿지 못해도 기록을 잃지 않는지. 실제 몽고에 **서버 두 대**를
 * 띄워서 본다 — 동시에 온 요청 가운데 하나만 고르는 일은 가짜 모델로 확인할 수 없다.
 * 만든 독자의 것만 지운다.
 */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';
/** 비우면 `.env`의 값이 들어오므로 기본값을 그대로 적는다 */
process.env.REFRESH_TOKEN_TTL_DAYS = '30';
process.env.ANON_REFRESH_TOKEN_TTL_DAYS = '365';

/** 요청이 여러 번 오가서, 컴퓨터가 바쁘면 기본값 5초를 넘길 수 있다 */
jest.setTimeout(60_000);

const DAY_MS = 24 * 60 * 60 * 1000;

describe('토큰 재발급 (e2e)', () => {
  let servers: NestExpressApplication[];
  let readers: Model<Reader>;
  let tokens: Model<RefreshToken>;
  let calls = 0;
  const made: string[] = [];

  beforeAll(async () => {
    servers = await Promise.all(
      [0, 1].map(async () => {
        const module = await Test.createTestingModule({
          imports: [AppModule],
        }).compile();
        const app = module.createNestApplication<NestExpressApplication>();
        app.setGlobalPrefix('api');
        app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
        app.set('trust proxy', 1);
        /** 한 번만 연다 — 열지 않고 넘기면 supertest가 요청마다 열고 닫아서, 겹친 요청이 끊긴다 */
        await app.listen(0, '127.0.0.1');
        return app;
      }),
    );
    readers = servers[0].get(getModelToken(Reader.name));
    tokens = servers[0].get(getModelToken(RefreshToken.name));
  });

  afterAll(async () => {
    const ids = made.map((id) => new Types.ObjectId(id));
    await tokens.deleteMany({ readerId: { $in: ids } });
    await readers.deleteMany({ _id: { $in: ids } });
    await Promise.all(servers.map((app) => app.close()));
  });

  /** 로그인 쪽은 IP마다 횟수를 세서, 부를 때마다 다른 곳에서 온 것으로 한다 */
  const post = (path: string, body?: object, server = 0) => {
    calls += 1;
    return request(servers[server].getHttpServer() as App)
      .post(`/api/auth/${path}`)
      .set('X-Forwarded-For', `10.0.${calls >> 8}.${calls & 255}`)
      .send(body);
  };
  const refresh = (refreshToken: string, server = 0) =>
    post('refresh', { refreshToken }, server);
  const renew = async (refreshToken: string, server = 0) =>
    (await refresh(refreshToken, server).expect(200)).body as IssuedTokens;

  const anonymous = async () => {
    const res = await post('anonymous').expect(200);
    const { reader, refreshToken } = res.body as SignInResult;
    made.push(reader.id);
    return { id: reader.id, first: refreshToken };
  };
  const signedIn = async () => {
    const id = new Types.ObjectId();
    await readers.create({
      _id: id,
      nickname: '시험',
      accounts: [{ provider: 'kakao', providerId: `test-${id.toString()}` }],
    });
    made.push(id.toString());
    return id.toString();
  };

  const row = (token: string) =>
    tokens.findOne({
      tokenHash: createHash('sha256').update(token).digest('hex'),
    });
  const daysLeft = async (token: string) =>
    Math.round(((await row(token))!.expiresAt.getTime() - Date.now()) / DAY_MS);
  const expireIn = async (token: string, ms: number) =>
    tokens.updateOne(
      { _id: (await row(token))!._id },
      { $set: { expiresAt: new Date(Date.now() + ms) } },
    );

  describe('답이 앱에 닿지 못했을 때', () => {
    it('쓴 토큰으로 다시 받으면 같은 독자로 이어진다', async () => {
      const { id, first } = await anonymous();
      await renew(first); // 앱에 닿지 못한 답

      const { accessToken } = await renew(first, 1);

      const me = await request(servers[0].getHttpServer() as App)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect((me.body as { id: string }).id).toBe(id);
    });

    it('여러 번 연달아 놓쳐도 마지막에 받은 것으로 이어진다', async () => {
      const { first } = await anonymous();
      for (const server of [0, 1, 0, 1]) await renew(first, server);

      const second = await renew(first);
      await renew(second.refreshToken); // 여기서도 놓친다
      const third = await renew(second.refreshToken, 1);

      await renew(third.refreshToken);
    });

    /** 앞의 토큰이 먼저 지워지면 새 토큰을 받아 줄 근거가 사라진다 */
    it('쓴 토큰은 새 토큰보다 먼저 만료되지 않는다', async () => {
      const { first } = await anonymous();
      await expireIn(first, 60_000);

      const second = await renew(first);

      const [before, after] = [
        await row(first),
        await row(second.refreshToken),
      ];
      expect(before!.expiresAt.getTime()).toBeGreaterThanOrEqual(
        after!.expiresAt.getTime(),
      );
    });

    it('같은 토큰으로 두 서버에 동시에 물어도 모두 받고, 받은 것으로 이어진다', async () => {
      const { first } = await anonymous();

      const got = await Promise.all(
        [0, 1, 0, 1].map((server) => renew(first, server)),
      );

      await renew(got[2].refreshToken);
    });
  });

  describe('도난', () => {
    it('새 토큰이 쓰인 뒤에 앞의 토큰이 오면 모두 끊는다', async () => {
      const { first } = await anonymous();
      const second = await renew(first);
      const third = await renew(second.refreshToken);

      await refresh(first, 1).expect(401);

      await refresh(second.refreshToken).expect(401);
      await refresh(third.refreshToken).expect(401);
    });

    it('한 토큰에서 나간 둘이 모두 쓰이면 모두 끊는다', async () => {
      const { first } = await anonymous();
      const mine = await renew(first);
      const stolen = await renew(first, 1);
      const next = await renew(mine.refreshToken);

      await refresh(stolen.refreshToken, 1).expect(401);

      await refresh(next.refreshToken).expect(401);
    });

    it('둘이 두 서버에 동시에 와도 둘 다 이어지지는 않는다', async () => {
      for (let round = 0; round < 15; round += 1) {
        const { first } = await anonymous();
        const pair = [await renew(first), await renew(first, 1)];

        const got = await Promise.all(
          pair.map(({ refreshToken }, server) => refresh(refreshToken, server)),
        );

        expect(got.filter(({ status }) => status === 200).length).toBeLessThan(
          2,
        );
      }
    });
  });

  describe('로그아웃과 계정 삭제', () => {
    it('로그아웃하면 아직 살아 있던 앞의 토큰과 놓친 토큰도 막힌다', async () => {
      const { first } = await anonymous();
      const lost = await renew(first);
      const second = await renew(first);

      await post('logout', { refreshToken: second.refreshToken }).expect(204);

      await refresh(second.refreshToken).expect(401);
      await refresh(first).expect(401);
      await refresh(lost.refreshToken).expect(401);
    });

    it('답을 놓친 채 앞의 토큰으로 로그아웃해도 나간 토큰이 막힌다', async () => {
      const { first } = await anonymous();
      const lost = await renew(first);

      await post('logout', { refreshToken: first }).expect(204);

      await refresh(lost.refreshToken).expect(401);
    });

    it('재발급과 로그아웃이 겹쳐도 살아남는 토큰이 없다', async () => {
      for (let round = 0; round < 15; round += 1) {
        const { first } = await anonymous();
        const second = await renew(first);

        const [got] = await Promise.all([
          refresh(second.refreshToken, 1),
          post('logout', { refreshToken: second.refreshToken }),
        ]);

        await refresh(first).expect(401);
        if (got.status === 200) {
          const { refreshToken } = got.body as IssuedTokens;
          await refresh(refreshToken).expect(401);
        }
      }
    });

    it('계정을 지우면 앞의 토큰도 막힌다', async () => {
      const { first } = await anonymous();
      const second = await renew(first);

      await request(servers[0].getHttpServer() as App)
        .delete('/api/readers/me')
        .set('Authorization', `Bearer ${second.accessToken}`)
        .expect(204);

      await refresh(first).expect(401);
      await refresh(second.refreshToken).expect(401);
    });
  });

  describe('쉬어도 되는 기간', () => {
    it('익명 독자는 1년, 로그인한 독자는 30일이다', async () => {
      const { first } = await anonymous();
      const id = await signedIn();
      const issued = await servers[0].get(TokenService).issue(id);

      expect(await daysLeft(first)).toBe(365);
      expect(await daysLeft((await renew(first)).refreshToken)).toBe(365);
      expect(await daysLeft(issued.refreshToken)).toBe(30);
      expect(
        await daysLeft((await renew(issued.refreshToken)).refreshToken),
      ).toBe(30);
    });

    it('예전에 30일로 받은 익명 토큰은 다음 재발급에서 1년이 된다', async () => {
      const { first } = await anonymous();
      await expireIn(first, DAY_MS);

      const second = await renew(first);

      expect(await daysLeft(second.refreshToken)).toBe(365);
    });

    it('만료된 토큰은 받지 않는다', async () => {
      const { first } = await anonymous();
      await expireIn(first, -1000);

      await refresh(first).expect(401);
    });

    it('익명 독자가 로그인하면 30일이 되고 익명 토큰은 막힌다', async () => {
      const { id, first } = await anonymous();
      const second = await renew(first);
      const into = await signedIn();

      const issued = await servers[0].get(AuthService).enter(into, id);

      expect(await daysLeft(issued.refreshToken)).toBe(30);
      await refresh(first).expect(401);
      await refresh(second.refreshToken).expect(401);
      await renew(issued.refreshToken);
    });

    it('폐기한 익명 토큰은 1년 동안 쌓아 두지 않는다', async () => {
      const { first } = await anonymous();
      const second = await renew(first);
      await renew(second.refreshToken);

      expect(await daysLeft(first)).toBe(30);
    });
  });
});
