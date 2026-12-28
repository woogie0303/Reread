import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/reread_test';
process.env.FEATURE_GARDEN = 'true';

describe('기능 켜고 끄기 (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(() => app.close());

  it('토큰 없이 받는다', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/features')
      .expect(200);

    expect(res.body).toEqual({ garden: true });
  });

  /** 앱에 남은 토큰이 만료됐어도 켜고 끄는 값은 받아야 한다 */
  it('못 쓰는 토큰이 붙어 와도 받는다', () =>
    request(app.getHttpServer())
      .get('/api/features')
      .set('Authorization', 'Bearer not.a.token')
      .expect(200));
});
