import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { Day } from '../common/time-zone';
import type { Turn } from './garden.rules';

/** 다 읽은 책 하나 — 다시 읽어 또 끝내면 `read`가 하나 는다 */
@Schema({ _id: false })
export class FinishedRead {
  @Prop({ type: Types.ObjectId, required: true })
  bookId!: Types.ObjectId;

  /** 몇 번째 완독인지, 0부터 */
  @Prop({ required: true, min: 0 })
  read!: number;
}

const FinishedReadSchema = SchemaFactory.createForClass(FinishedRead);

/** 자리와 방향 */
@Schema({ _id: false })
export class Placed {
  /** 뒤쪽 모서리가 (0, 0) — `Cell`을 본다 */
  @Prop({ required: true })
  x!: number;

  @Prop({ required: true })
  z!: number;

  @Prop({ type: Number, required: true, enum: [0, 1, 2, 3] })
  turn!: Turn;
}

const PlacedSchema = SchemaFactory.createForClass(Placed);

@Schema({ _id: false, id: false })
export class GardenItem extends Placed {
  /** 앱이 만든 값. 답을 못 받아 다시 보내도 하나만 놓이게 한다. */
  @Prop({ required: true })
  id!: string;

  @Prop({ required: true })
  kind!: string;

  /** 놓은 날 — 독자의 시간대로 정한 날짜 */
  @Prop({ type: String, required: true })
  placedOn!: Day;

  /**
   * 이 물건에 쓴 읽은 날. 남은 씨앗은 어디에도 적지 않고 '아직 쓰지 않은 읽은 날'로 센다 —
   * 읽은 날을 취소하고 다시 채우거나 두 마당을 합쳐도 맞출 숫자가 없다.
   */
  @Prop({ type: [String], default: [] })
  paidWith!: Day[];

  /** 집에만 있다. 책을 지우면 집은 남고 이것만 지운다. */
  @Prop({ type: FinishedReadSchema })
  book?: FinishedRead;
}

const GardenItemSchema = SchemaFactory.createForClass(GardenItem);

/**
 * 독자의 마당. 하루에 하나, 남은 씨앗, 빈 칸을 한 번에 지켜야 하는데 단독으로 도는 몽고에는
 * 트랜잭션이 없어서 독자마다 문서 하나에 모두 담는다.
 */
@Schema({ timestamps: true, collection: 'gardens' })
export class Garden {
  @Prop({ type: Types.ObjectId, ref: 'Reader', required: true, unique: true })
  readerId!: Types.ObjectId;

  /** 고칠 때마다 하나씩 는다 — 읽은 뒤로 바뀌지 않았을 때만 쓴다 */
  @Prop({ required: true })
  rev!: number;

  @Prop({ type: [GardenItemSchema], default: [] })
  items!: GardenItem[];

  /** 옮긴 책장. 없으면 규칙의 처음 자리다. */
  @Prop({ type: PlacedSchema })
  shelf?: Placed;
}

export const GardenSchema = SchemaFactory.createForClass(Garden);
