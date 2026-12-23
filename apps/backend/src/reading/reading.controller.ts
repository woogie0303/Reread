import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentReader } from '../common/current-reader.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TimeZone } from '../common/time-zone';
import {
  MarkReadingDayDto,
  ReadingDayParam,
  ReadingMonthQuery,
  ReadingYearQuery,
} from './dto/reading.dto';
import { ReadingService } from './reading.service';

/**
 * 읽기 기록. 날짜와 쪽수만 준다 — 막대를 얼마나 채울지, 요일을 뭐라 부를지는
 * 화면이 정한다.
 */
@Controller('reading')
@UseGuards(JwtAuthGuard)
export class ReadingController {
  constructor(private readonly reading: ReadingService) {}

  @Get('week')
  week(@CurrentReader() readerId: string, @TimeZone() zone: string) {
    return this.reading.week(readerId, zone);
  }

  /** 달력이 오갈 수 있는 달 — 가입한 달부터 */
  @Get('range')
  range(@CurrentReader() readerId: string, @TimeZone() zone: string) {
    return this.reading.range(readerId, zone);
  }

  /** ?year= &month= — 그 달 1일부터 마지막 날까지 */
  @Get('days')
  days(@CurrentReader() readerId: string, @Query() query: ReadingMonthQuery) {
    return this.reading.month(readerId, query.year, query.month);
  }

  /** 언제였든 가장 최근에 읽은 서른 날 */
  @Get('recent')
  recent(@CurrentReader() readerId: string) {
    return this.reading.recent(readerId);
  }

  /** ?year= — 그 해의 읽은 날만 */
  @Get('year')
  year(@CurrentReader() readerId: string, @Query() query: ReadingYearQuery) {
    return this.reading.year(readerId, query.year);
  }

  /** 쪽수 없이 읽은 날로 표시한다 — 오늘이거나 지난 이레 */
  @Post('days')
  @HttpCode(200)
  markDay(
    @CurrentReader() readerId: string,
    @TimeZone() zone: string,
    @Body() dto: MarkReadingDayDto,
  ) {
    return this.reading.markDay(readerId, dto.day, zone, dto.bookId);
  }

  /** 잘못 누른 표시를 뗀다 — 쪽수와 문장으로 생긴 표시는 그대로다 */
  @Delete('days/:day')
  unmarkDay(
    @CurrentReader() readerId: string,
    @Param() { day }: ReadingDayParam,
  ) {
    return this.reading.unmarkDay(readerId, day);
  }

  @Get('genres')
  genres(@CurrentReader() readerId: string) {
    return this.reading.genreStats(readerId);
  }
}
