import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type Features = {
  /** 홈 맨 위의 책갈피 화면 */
  bookmarkHome: boolean;
  /** 읽던 자리 알림 */
  reminders: boolean;
  /** 매듭과 물건으로 자라기 */
  growth: boolean;
};

/**
 * 앱을 새로 내지 않고 기능을 켜고 끄는 값. 환경 변수로만 정하고 독자마다 다르지 않다.
 * 정확히 `true`일 때만 켠다 — 값이 없거나 잘못 적혔을 때 덜 된 기능이 열리면 안 된다.
 *
 * 토큰 없이 받는다. 로그인 전 화면도 이 값을 알아야 하고, 돌려주는 것에 독자의 정보가 없다.
 */
@Controller('features')
export class FeaturesController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  get(): Features {
    return {
      bookmarkHome: this.isOn('FEATURE_BOOKMARK_HOME'),
      reminders: this.isOn('FEATURE_REMINDERS'),
      growth: this.isOn('FEATURE_GROWTH'),
    };
  }

  private isOn(name: string): boolean {
    return this.config.get<string>(name) === 'true';
  }
}
