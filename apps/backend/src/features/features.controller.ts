import { Controller, Get, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type Features = {
  /** 홈과 읽기 기록의 마당 */
  garden: boolean;
};

/** 상점에 저장하는 일도 이 값을 본다 */
export const gardenOn = (config: ConfigService) =>
  config.get<string>('FEATURE_GARDEN') === 'true';

/**
 * 앱을 새로 내지 않고 기능을 켜고 끄는 값. 환경 변수로만 정하고 독자마다 다르지 않다.
 * 정확히 `true`일 때만 켠다 — 값이 없거나 잘못 적혔을 때 덜 된 기능이 열리면 안 된다.
 *
 * 토큰 없이 받는다. 로그인 전 화면도 이 값을 알아야 하고, 돌려주는 것에 독자의 정보가 없다.
 */
@Controller('features')
export class FeaturesController implements OnModuleInit {
  private readonly log = new Logger(FeaturesController.name);

  constructor(private readonly config: ConfigService) {}

  /** 값을 빠뜨리면 조용히 꺼진 채 나간다 — 띄운 사람이 로그에서 알아채게 한다 */
  onModuleInit() {
    this.log.log(`마당: ${this.get().garden ? '켜짐' : '꺼짐'}`);
  }

  @Get()
  get(): Features {
    return { garden: gardenOn(this.config) };
  }
}
