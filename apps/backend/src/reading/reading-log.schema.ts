import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { addDays, dayIn, type Day } from '../common/time-zone';

/**
 * `day`에 적힌 시각을 날짜로 읽는 시간대. **독자의 시간대가 아니라 저장하는 약속이다.**
 *
 * 날짜는 독자의 시간대로 먼저 정하고(`dayIn`), 그 이름을 UTC 0시로 적는다. 예전 서버는
 * 자기 시간대의 0시를 적었는데, 서버가 UTC였든 서울이었든 그 시각을 서울 시간으로 읽으면
 * 그때 보여준 날짜가 그대로 나온다. 그래서 옛 기록을 옮기지 않아도 되고, 예전 서버로
 * 되돌려도 새 기록이 읽힌다.
 */
const LOG_ZONE = 'Asia/Seoul';
const LOG_OFFSET = '+09:00';

/** 날짜를 `ReadingLog.day`에 적는 꼴로 */
export function logDayOf(day: Day): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** `ReadingLog.day`에 적힌 시각이 며칠인지 */
export function dayOfLog(at: Date): Day {
  return dayIn(at, LOG_ZONE);
}

/** `from`부터 `to`까지(둘 다 든다)의 기록을 찾는 조건 */
export function logWindow(from: Day, to: Day): { $gte: Date; $lt: Date } {
  return {
    $gte: new Date(`${from}T00:00:00${LOG_OFFSET}`),
    $lt: new Date(`${addDays(to, 1)}T00:00:00${LOG_OFFSET}`),
  };
}

/** 집계에서 `dayOfLog`와 같은 일을 하는 식 */
export const LOG_DAY = {
  $dateToString: { date: '$day', format: '%Y-%m-%d', timezone: LOG_ZONE },
};

/**
 * 하루에 몇 쪽 읽었는지.
 *
 * 따로 기록하는 화면을 두지 않는다 — 읽은 데까지 표시를 옮기면 그 차이가 곧
 * 그날 읽은 양이다. 읽고 나서 한 번 더 적게 만들면 아무도 적지 않는다.
 */
@Schema({ timestamps: true, collection: 'reading_logs' })
export class ReadingLog {
  @Prop({ type: Types.ObjectId, ref: 'Reader', required: true, index: true })
  readerId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Book', required: true })
  bookId!: Types.ObjectId;

  /** 시각이 아니라 날짜다 — `logDayOf`로 적고 `dayOfLog`로 읽는다 */
  @Prop({ required: true })
  day!: Date;

  @Prop({ required: true, min: 0 })
  pages!: number;
}

export type ReadingLogDocument = HydratedDocument<ReadingLog>;
export const ReadingLogSchema = SchemaFactory.createForClass(ReadingLog);

/** 같은 날 같은 책은 한 줄로 쌓인다 */
ReadingLogSchema.index({ readerId: 1, bookId: 1, day: 1 }, { unique: true });
ReadingLogSchema.index({ readerId: 1, day: -1 });
