import { Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsMongoId,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class ReadingYearQuery {
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;
}

export class ReadingMonthQuery extends ReadingYearQuery {
  /** 1~12 — 자바스크립트 Date와 달리 0부터 세지 않는다 */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;
}

export class ReadingDayParam {
  /** 'YYYY-MM-DD'. 모양은 정규식이, 2월 31일 같은 없는 날은 strict가 거른다. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '날짜가 올바르지 않아요.' })
  @IsISO8601({ strict: true }, { message: '날짜가 올바르지 않아요.' })
  day!: string;
}

export class MarkReadingDayDto extends ReadingDayParam {
  /** 어느 책을 읽었는지 — 오늘이면 그 책을 '최근에 읽은 책'으로 올린다 */
  @IsOptional()
  @IsMongoId({ message: '책을 찾지 못했어요.' })
  bookId?: string;
}
