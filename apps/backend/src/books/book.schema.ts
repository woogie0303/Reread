import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import type { Day } from '../common/time-zone';

/**
 * 장르 갈래. 책 검색(카카오·Open Library)은 장르를 안 주거나(카카오) 정돈되지 않은
 * 태그 뭉치라(Open Library) 자동으로 채우지 못한다 — 등록 화면에서 독자가 이 목록
 * 중 하나를 고른다.
 */
export const GENRES = [
  '소설',
  '판타지·SF',
  '미스터리·스릴러',
  '로맨스',
  '청소년·아동',
  '에세이',
  '시',
  '희곡',
  '인문·철학',
  '역사',
  '전기·자서전',
  '사회과학',
  '경제·경영',
  '과학',
  '예술',
  '자기계발',
  '기타',
] as const;
export type Genre = (typeof GENRES)[number];

export const BOOK_STATUSES = ['reading', 'finished', 'stopped'] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

/** 다시 읽기 전에 끝까지 읽은 기록 하나 */
@Schema({ _id: false })
export class PastRead {
  @Prop()
  startedAt?: Date;

  @Prop({ required: true })
  finishedAt!: Date;
}

export const PastReadSchema = SchemaFactory.createForClass(PastRead);

/** 상태는 따로 적지 않고 날짜에서 읽는다 — 같은 사실을 두 군데 적으면 어긋난다 */
export function statusOf(book: {
  finishedAt?: Date | null;
  stoppedAt?: Date | null;
}): BookStatus {
  if (book.finishedAt) return 'finished';
  return book.stoppedAt ? 'stopped' : 'reading';
}

@Schema({ _id: false })
export class ProgressLock {
  /** 누가 걸었는지 — 자기가 건 것만 푼다 */
  @Prop({ type: Types.ObjectId, required: true })
  key!: Types.ObjectId;

  /** 서버가 도중에 꺼져도 이 시각이 지나면 다음 요청이 가져간다 */
  @Prop({ required: true })
  until!: Date;
}

const ProgressLockSchema = SchemaFactory.createForClass(ProgressLock);

/** 진도를 줄일 때 덜어낸 하루치 — `reading_logs`의 한 줄에서 뺀 만큼 */
@Schema({ _id: false })
export class TrimmedPages {
  /** `ReadingLog.day`에 적힌 값 그대로 */
  @Prop({ required: true })
  day!: Date;

  @Prop({ required: true })
  pages!: number;

  @Prop({ required: true })
  recordedAt!: Date;
}

const TrimmedPagesSchema = SchemaFactory.createForClass(TrimmedPages);

/**
 * 마지막으로 진도를 줄인 일. 200쪽을 20쪽으로 잘못 적었다가 200쪽으로 바로잡으면, 180쪽을
 * 새로 읽은 것이 아니라 줄인 것을 되돌린 것이다 — 그때 되살리려고 하나만 적어 둔다.
 * 줄인 그날에만 쓴다. 날이 바뀐 뒤 그 쪽을 지나가면 정말 거기까지 읽은 것으로 본다.
 */
@Schema({ _id: false })
export class Correction {
  /** 줄인 날 — 독자의 시간대로 정한 날짜 */
  @Prop({ type: String, required: true })
  day!: Day;

  /** 줄이기 전의 쪽. 여기까지 다시 오면 되돌린 것으로 본다. */
  @Prop({ required: true })
  page!: number;

  /** 줄이기 전의 시작한 쪽. 시작한 쪽이 없는 옛 책이면 없다. */
  @Prop()
  startPage?: number;

  /** 줄인 뒤의 쪽. 지금 쪽과 다르면(이걸 모르는 옛 서버가 옮겼으면) 쓰지 않는다. */
  @Prop({ required: true })
  to!: number;

  @Prop({ type: [TrimmedPagesSchema], default: [] })
  trimmed!: TrimmedPages[];
}

const CorrectionSchema = SchemaFactory.createForClass(Correction);

/**
 * 책 — 문장이 온 곳이자 읽은 기록 그 자체다. 어휘 항목은 책에 속하지 않는다
 * (여러 책을 건너다니는 것이 어휘 항목이고, 그 이동이 재회다). 책에 남는 것은
 * 진도와, 어휘 항목 없이 그냥 좋아서 담아둔 문장뿐이다.
 */
@Schema({
  timestamps: true,
  toJSON: {
    transform: (_doc, json: Record<string, unknown>) => ({
      ...json,
      status: statusOf(json),
    }),
  },
})
export class Book {
  @Prop({ type: Types.ObjectId, ref: 'Reader', required: true, index: true })
  readerId!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  title!: string;

  @Prop({ required: true, trim: true })
  author!: string;

  @Prop({ min: 1 })
  pages?: number;

  /** 표지 이미지 주소. 없으면 앱이 책등 색만으로 책을 그린다. */
  @Prop()
  cover?: string;

  /**
   * 그림 표지의 번호(`cover-art.ts`). 서버가 한 번 고르고 다시 바꾸지 않는다 — 제목을 고치거나
   * 계정으로 옮겨도 표지는 그대로다. 이 값이 생기기 전의 책은 목록을 처음 줄 때 채운다.
   */
  @Prop({ min: 0 })
  coverArt?: number;

  @Prop({ type: String, enum: GENRES })
  genre?: Genre;

  /** 책등 그라디언트 두 색 — 라벨 없이 출처를 알려준다 */
  @Prop({ type: [String], default: [] })
  spine!: string[];

  @Prop({ default: 0, min: 0 })
  currentPage!: number;

  /**
   * 이 앱에서 읽기 시작한 쪽 — 등록할 때 적은 쪽수다. 그 앞은 앱 밖에서 읽은 것이라 읽은
   * 양에 넣지 않는다. 이보다 앞으로 진도를 고치면 함께 내려간다. 이 값이 생기기 전의 책에는
   * 없고, 그 책들은 등록할 때 적은 쪽수까지 읽은 양에 들어 있어 0으로 읽는다.
   */
  @Prop({ min: 0 })
  startPage?: number;

  @Prop()
  startedAt?: Date;

  @Prop()
  lastReadAt?: Date;

  /** 다 읽은 날 */
  @Prop()
  finishedAt?: Date;

  /** 그만 읽기로 한 날. 문장과 읽은 기록은 그대로 남는다. */
  @Prop()
  stoppedAt?: Date;

  /** 다시 읽기 전의 완독들 — 오래된 것부터 */
  @Prop({ type: [PastReadSchema], default: [] })
  pastReads!: PastRead[];

  /**
   * 홈 맨 위에 크게 세울 책. 한 독자에 한 권뿐이다 — 고정하면 다른 책의 고정은
   * 풀린다(`books.service.ts`). 고정한 책이 없으면 가장 최근에 읽은 책이 선다.
   */
  @Prop({ default: false })
  pinned!: boolean;

  /** 진도를 차례로 고치려고 잠깐 거는 잠금(`BooksService.inTurn`). 응답에는 싣지 않는다. */
  @Prop({ type: ProgressLockSchema, select: false })
  progressLock?: ProgressLock;

  /** 다음에 앞으로 옮기면 지운다. 응답에는 싣지 않는다. */
  @Prop({ type: CorrectionSchema, select: false })
  correction?: Correction;
}

export type BookDocument = HydratedDocument<Book>;
export const BookSchema = SchemaFactory.createForClass(Book);

/** 내 책장은 언제나 '내 것 중에서' 찾는다 */
BookSchema.index({ readerId: 1, createdAt: -1 });
