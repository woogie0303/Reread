import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReadingModule } from '../reading/reading.module';
import { GardenController } from './garden.controller';
import { GardenService } from './garden.service';

/** 모델과 규칙은 `AuthModule`이 내보낸다 — 익명의 마당을 합칠 때도 같은 것을 쓴다 */
@Module({
  imports: [AuthModule, ReadingModule],
  controllers: [GardenController],
  providers: [GardenService],
})
export class GardenModule {}
