import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { Turn } from '../garden.rules';

/** 땅이 아무리 커져도 이보다 멀지 않다 */
const FAR = 1000;

export class FinishedReadDto {
  @IsMongoId({ message: '책을 찾지 못했어요.' })
  bookId!: string;

  @IsInt()
  @Min(0)
  read!: number;
}

/** 옮기거나 돌릴 때도 셋을 다 보낸다 — 두 번 보내도 같은 자리다 */
export class SpotDto {
  @IsInt()
  @Min(0)
  @Max(FAR)
  x!: number;

  @IsInt()
  @Min(0)
  @Max(FAR)
  z!: number;

  @IsIn([0, 1, 2, 3])
  turn!: Turn;
}

export class PlaceItemDto extends SpotDto {
  /** 앱이 물건마다 새로 만든다. 다시 보낼 때는 같은 값을 보낸다. */
  @IsUUID(undefined, { message: 'id가 올바르지 않아요.' })
  id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  kind!: string;

  /** 독자가 화면에서 본 값 */
  @IsInt()
  @Min(0)
  price!: number;

  /** 집일 때만 — `GET /garden`의 `houses`에서 고른다 */
  @IsOptional()
  @ValidateNested()
  @Type(() => FinishedReadDto)
  book?: FinishedReadDto;
}
