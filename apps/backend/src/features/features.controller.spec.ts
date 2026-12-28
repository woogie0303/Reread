import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FeaturesController } from './features.controller';

/** ConfigService는 넘긴 값보다 process.env를 먼저 본다 — 실제와 같은 길로 시험한다 */
const make = (value?: string) => {
  if (value !== undefined) process.env.FEATURE_GARDEN = value;
  return new FeaturesController(new ConfigService());
};
const get = (value?: string) => make(value).get();

describe('FeaturesController', () => {
  const before = { ...process.env };

  beforeEach(() => delete process.env.FEATURE_GARDEN);
  afterAll(() => {
    process.env = before;
  });

  it('정확히 true일 때만 켠다', () => {
    expect(get('true')).toEqual({ garden: true });
  });

  it.each([undefined, '', 'false', '0', '1', 'TRUE', 'yes'])(
    "'%s'는 꺼진 것으로 본다",
    (value) => expect(get(value)).toEqual({ garden: false }),
  );

  it.each([
    ['true', '마당: 켜짐'],
    [undefined, '마당: 꺼짐'],
  ])('켤 때 %s이면 로그에 한 줄 남긴다', (value, line) => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    make(value).onModuleInit();
    expect(log.mock.calls).toEqual([[line]]);
    log.mockRestore();
  });
});
