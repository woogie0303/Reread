import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, type Model } from 'mongoose';
import type { Day } from '../common/time-zone';

/**
 * 읽은 날이 무엇으로 표시됐는지.
 *
 * - `pages` 진도를 앞으로 옮겼다
 * - `button` '오늘 조금 읽었어요'
 * - `sentence` 책에서 문장을 담았다
 * - `backfill` 지난 날을 나중에 채웠다
 */
export const READING_SOURCES = [
  'pages',
  'button',
  'sentence',
  'backfill',
] as const;
export type ReadingSource = (typeof READING_SOURCES)[number];

@Schema({ _id: false })
export class ReadingMark {
  @Prop({ type: String, enum: READING_SOURCES, required: true })
  source!: ReadingSource;

  /**
   * 어느 책의 진도인지 — `pages`에만 있다. 그 책의 진도를 되돌릴 때 그 책의 표시만 떼려고
   * 둔다. 책을 지워도 표시는 남아서, 없는 책을 가리킬 수 있다.
   */
  @Prop({ type: Types.ObjectId })
  bookId?: Types.ObjectId;

  /** 실제로 적은 시각 — 채운 날이면 그날이 아니라 채운 때다 */
  @Prop({ required: true })
  recordedAt!: Date;
}

export const ReadingMarkSchema = SchemaFactory.createForClass(ReadingMark);

/**
 * 독자가 책을 읽은 날. 독자와 날짜마다 한 줄이고, 표시가 하나라도 있으면 읽은 날이다.
 *
 * 쪽수(`reading_logs`)와 따로 둔다 — 쪽수 없이도 읽은 날일 수 있고, 책이나 문장을 지워도
 * 그날 읽었다는 사실은 남는다. 점수가 아니라 있었던 일만 적는다.
 */
@Schema({ timestamps: true, collection: 'reading_days' })
export class ReadingDay {
  @Prop({ type: Types.ObjectId, ref: 'Reader', required: true })
  readerId!: Types.ObjectId;

  /** 적을 때의 시간대로 정한 날짜. 시간대가 바뀌어도 고치지 않는다. */
  @Prop({ type: String, required: true })
  day!: Day;

  /** 취소해서 비어 있을 수 있다 — 그러면 읽은 날이 아니다 */
  @Prop({ type: [ReadingMarkSchema], default: [] })
  marks!: ReadingMark[];
}

export type ReadingDayDocument = HydratedDocument<ReadingDay>;
export const ReadingDaySchema = SchemaFactory.createForClass(ReadingDay);

/** 여러 번 보내도 하루에 한 줄이다 */
ReadingDaySchema.index({ readerId: 1, day: 1 }, { unique: true });

/**
 * 그날에 표시를 단다. 같은 출처(쪽수면 같은 책)의 표시가 이미 있으면 처음 것을 그대로 둔다 —
 * 그래서 몇 번을 불러도, 동시에 불러도 결과가 같다.
 *
 * 줄을 만드는 일과 표시를 다는 일을 나눈다. 한 번에 하면 표시가 이미 있을 때 조건에 맞는
 * 줄이 없어서 새 줄을 만들려다 유일 인덱스에 부딪힌다.
 */
export async function addMark(
  days: Model<ReadingDay>,
  readerId: Types.ObjectId,
  day: Day,
  mark: ReadingMark,
): Promise<void> {
  await days.updateOne(
    { readerId, day },
    { $setOnInsert: { marks: [] } },
    { upsert: true },
  );
  const same = mark.bookId
    ? { source: mark.source, bookId: mark.bookId }
    : { source: mark.source };
  await days.updateOne(
    { readerId, day, marks: { $not: { $elemMatch: same } } },
    { $push: { marks: mark } },
  );
}
