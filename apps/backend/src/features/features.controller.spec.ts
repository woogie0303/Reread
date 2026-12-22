import { ConfigService } from '@nestjs/config';
import { FeaturesController } from './features.controller';

const NAMES = [
  'FEATURE_BOOKMARK_HOME',
  'FEATURE_REMINDERS',
  'FEATURE_GROWTH',
] as const;

/** ConfigService는 넘긴 값보다 process.env를 먼저 본다 — 실제와 같은 길로 시험한다 */
const get = (env: Partial<Record<(typeof NAMES)[number], string>>) => {
  Object.assign(process.env, env);
  return new FeaturesController(new ConfigService()).get();
};

describe('FeaturesController', () => {
  const before = { ...process.env };

  beforeEach(() => NAMES.forEach((name) => delete process.env[name]));
  afterAll(() => {
    process.env = before;
  });

  it('값이 없으면 셋 다 꺼져 있다', () => {
    expect(get({})).toEqual({
      bookmarkHome: false,
      reminders: false,
      growth: false,
    });
  });

  it.each([
    ['FEATURE_BOOKMARK_HOME', 'bookmarkHome'],
    ['FEATURE_REMINDERS', 'reminders'],
    ['FEATURE_GROWTH', 'growth'],
  ])('%s=true는 %s만 켠다', (name, key) => {
    expect(get({ [name]: 'true' })).toEqual({
      bookmarkHome: false,
      reminders: false,
      growth: false,
      [key]: true,
    });
  });

  it.each(['', 'false', '0', '1', 'TRUE', 'yes'])(
    "'%s'는 꺼진 것으로 본다",
    (value) => {
      expect(get({ FEATURE_BOOKMARK_HOME: value }).bookmarkHome).toBe(false);
    },
  );
});
