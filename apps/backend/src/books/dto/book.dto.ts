import { ToBoolean } from '../../common/to-boolean';
import {
  BOOK_STATUSES,
  GENRES,
  type BookStatus,
  type Genre,
} from '../book.schema';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  MinLength,
} from 'class-validator';

export class CreateBookDto {
  @IsString()
  @MinLength(1)
  title!: string;

  @IsString()
  @MinLength(1)
  author!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  pages?: number;

  @IsOptional()
  @IsUrl({ require_tld: false })
  cover?: string;

  @IsOptional()
  @IsIn(GENRES)
  genre?: Genre;

  /** 책등 그라디언트 두 색 */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(2)
  @IsString({ each: true })
  spine?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  currentPage?: number;

  @IsOptional()
  @IsDateString()
  startedAt?: string;
}

export class UpdateBookDto extends CreateBookDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  declare title: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  declare author: string;

  @IsOptional()
  @IsDateString()
  lastReadAt?: string;

  /** 다 읽은 날. null을 보내면 '아직 읽는 중'으로 되돌린다. */
  @IsOptional()
  @IsDateString()
  finishedAt?: string | null;

  /** 홈 맨 위에 고정. true를 보내면 다른 책의 고정은 풀린다. */
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;
}

export class ListBooksQuery {
  @IsOptional()
  @IsIn(BOOK_STATUSES, { message: '책의 상태가 올바르지 않아요.' })
  status?: BookStatus;

  /** 1.0.2까지의 앱이 쓴다. false는 '다 읽지 않은 책'이라 그만 읽은 책도 든다. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  finished?: boolean;
}

export class SearchBooksQuery {
  @IsString()
  @MinLength(1)
  q!: string;
}
