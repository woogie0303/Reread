import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { Ask, AskSchema } from '../asks/ask.schema';
import { AuthModule } from '../auth/auth.module';
import {
  OAuthTicket,
  OAuthTicketSchema,
} from '../auth/schemas/oauth-ticket.schema';
import {
  RefreshToken,
  RefreshTokenSchema,
} from '../auth/schemas/refresh-token.schema';
import { Book, BookSchema } from '../books/book.schema';
import { Garden, GardenSchema } from '../garden/garden.schema';
import { LexicalItem, LexicalItemSchema } from '../items/lexical-item.schema';
import { ReadingDay, ReadingDaySchema } from '../reading/reading-day.schema';
import { ReadingLog, ReadingLogSchema } from '../reading/reading-log.schema';
import { Retell, RetellSchema } from '../retells/retell.schema';
import { Sentence, SentenceSchema } from '../sentences/sentence.schema';
import { AccountDeletionService } from './account-deletion.service';
import { LateWritesInterceptor } from './late-writes.interceptor';
import { Reader, ReaderSchema } from './reader.schema';
import { ReadersController } from './readers.controller';
import { ReadersService } from './readers.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Reader.name, schema: ReaderSchema },
      /** 계정 삭제가 독자의 것을 전부 찾아 지우려면 이 컬렉션들이 다 필요하다 */
      { name: Book.name, schema: BookSchema },
      { name: Sentence.name, schema: SentenceSchema },
      { name: LexicalItem.name, schema: LexicalItemSchema },
      { name: Ask.name, schema: AskSchema },
      { name: Retell.name, schema: RetellSchema },
      { name: ReadingLog.name, schema: ReadingLogSchema },
      { name: ReadingDay.name, schema: ReadingDaySchema },
      { name: Garden.name, schema: GardenSchema },
      { name: RefreshToken.name, schema: RefreshTokenSchema },
      { name: OAuthTicket.name, schema: OAuthTicketSchema },
    ]),
    AuthModule,
  ],
  controllers: [ReadersController],
  providers: [
    ReadersService,
    AccountDeletionService,
    /** 이 모듈만이 아니라 모든 쓰기 요청에 걸린다 */
    { provide: APP_INTERCEPTOR, useClass: LateWritesInterceptor },
  ],
})
export class ReadersModule {}
