import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isObjectIdOrHexString, Model, Types } from 'mongoose';
import { AppleTokenService } from '../auth/oauth/apple-token.service';
import { Ask } from '../asks/ask.schema';
import { OAuthTicket } from '../auth/schemas/oauth-ticket.schema';
import { RefreshToken } from '../auth/schemas/refresh-token.schema';
import { Book } from '../books/book.schema';
import { Garden } from '../garden/garden.schema';
import { LexicalItem } from '../items/lexical-item.schema';
import { ReadingDay } from '../reading/reading-day.schema';
import { ReadingLog } from '../reading/reading-log.schema';
import { Retell } from '../retells/retell.schema';
import { Sentence } from '../sentences/sentence.schema';
import { Departures } from './departures';
import { Reader } from './reader.schema';
import { sweep } from './sweep';

/**
 * 계정 삭제 — 독자가 맡긴 것을 전부 지운다. 앱스토어가 계정을 만드는 앱에 요구하는
 * 기능이고(심사 지침 5.1.1(v)), 로그아웃과 달리 되돌릴 수 없다.
 *
 * **독자 문서를 나머지 뒤에 지운다.** 몽고가 단일 서버면 트랜잭션이 없어서 중간에
 * 끊길 수 있는데, 독자가 먼저 사라지면 남은 문서가 주인 없이 영영 남고 다시 시도할
 * 길도 없다. 독자가 마지막에 남아 있으면 같은 요청을 다시 보내 이어서 지울 수 있다.
 * 그래서 이 일은 **몇 번을 불러도 결과가 같다** — 이미 지워진 것을 또 지우는 건
 * 아무 일도 아니다.
 *
 * 토큰도 지운다. 리프레시 토큰이 남으면 지워진 독자로 새 액세스 토큰을 받으려
 * 들고, 로그인 티켓은 이미 지워진 독자의 세션을 열어준다.
 *
 * 하나만 남는 것이 있다: Apple로 로그인한 독자의 Apple 쪽 연결(토큰 회수)이다.
 * 그건 로그인할 때 받은 authorizationCode를 Apple에 보내 바꿔야 하는데 지금은 그걸
 * 받아 두지 않는다 — 출시 전에 따로 붙인다(`apps/backend/AGENTS.md`).
 */
@Injectable()
export class AccountDeletionService {
  private readonly log = new Logger(AccountDeletionService.name);

  constructor(
    @InjectModel(Book.name) private readonly books: Model<Book>,
    @InjectModel(Sentence.name) private readonly sentences: Model<Sentence>,
    @InjectModel(LexicalItem.name) private readonly items: Model<LexicalItem>,
    @InjectModel(Ask.name) private readonly asks: Model<Ask>,
    @InjectModel(Retell.name) private readonly retells: Model<Retell>,
    @InjectModel(ReadingLog.name) private readonly logs: Model<ReadingLog>,
    @InjectModel(ReadingDay.name) private readonly days: Model<ReadingDay>,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokens: Model<RefreshToken>,
    @InjectModel(OAuthTicket.name)
    private readonly tickets: Model<OAuthTicket>,
    @InjectModel(Reader.name) private readonly readers: Model<Reader>,
    private readonly appleToken: AppleTokenService,
    @InjectModel(Garden.name) private readonly gardens: Model<Garden>,
    private readonly departures: Departures,
  ) {}

  /** 독자의 것이 사는 곳 전부 */
  private get owned() {
    return {
      books: this.books,
      sentences: this.sentences,
      items: this.items,
      asks: this.asks,
      retells: this.retells,
      logs: this.logs,
      days: this.days,
      gardens: this.gardens,
      refreshTokens: this.refreshTokens,
      tickets: this.tickets,
    };
  }

  async remove(readerId: string): Promise<void> {
    /** 빈 값으로 지우기를 시작하지 않는다 — 조건이 비면 모두의 것을 지울 수 있다 */
    if (!isObjectIdOrHexString(readerId)) {
      throw new NotFoundException('독자를 찾지 못했어요.');
    }
    const owner = { readerId: new Types.ObjectId(readerId) };
    await this.revokeApple(readerId);

    /** 서로 기대지 않는 것들이라 한꺼번에 — 독자 문서만 이것들이 끝난 뒤에 */
    await Promise.all(
      Object.values(this.owned).map((model: Model<any>) =>
        model.deleteMany(owner),
      ),
    );
    this.departures.deleted(readerId);
    await this.readers.deleteOne({ _id: owner.readerId });
    /** 위에서 지운 뒤 독자가 사라지기 전에 새로 적힌 것까지. 그보다 늦은 것은 적은 요청이 지운다. */
    await this.sweepLeftovers(readerId);

    this.log.warn(`계정을 삭제했어요: ${readerId}`);
  }

  /** 이미 지운 독자의 것을 한 번 더 지운다. **지워진 것이 확실한 독자에게만** 부른다. */
  async sweepLeftovers(readerId: string): Promise<void> {
    await sweep(this.owned, new Types.ObjectId(readerId), this.log);
  }

  /**
   * Apple로 로그인한 독자면 Apple 쪽 연결을 먼저 끊는다. **실패해도 삭제는 계속한다** —
   * Apple이 응답하지 않는다고 독자의 삭제 요청을 막으면 그게 더 큰 문제다(5.1.1(v)).
   * 대신 눈에 띄게 남긴다. 독자 문서보다 **먼저** 하는 이유는, 지운 뒤에는 어느 토큰을
   * 끊어야 하는지 알 길이 없어서다.
   */
  private async revokeApple(readerId: string): Promise<void> {
    if (!this.appleToken.enabled()) return;
    const reader = await this.readers.findById(readerId);
    const tokens = (reader?.accounts ?? [])
      .filter((account) => account.provider === 'apple' && account.refreshToken)
      .map((account) => account.refreshToken as string);

    for (const token of tokens) {
      try {
        await this.appleToken.revoke(token);
      } catch (error) {
        this.log.error(
          `Apple 연결을 끊지 못했어요(삭제는 계속해요): ${readerId} ${String(error)}`,
        );
      }
    }
  }
}
