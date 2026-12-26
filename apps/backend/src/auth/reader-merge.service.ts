import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Ask } from '../asks/ask.schema';
import { monthKey, readUsage } from '../asks/ask-usage';
import { Book } from '../books/book.schema';
import { GARDEN_RULES, type GardenRules } from '../garden/garden.rules';
import { Garden } from '../garden/garden.schema';
import { mergeGardens } from '../garden/garden.store';
import { LexicalItem } from '../items/lexical-item.schema';
import { addMark, ReadingDay } from '../reading/reading-day.schema';
import { ReadingLog } from '../reading/reading-log.schema';
import { Departures } from '../readers/departures';
import { Reader } from '../readers/reader.schema';
import { sweep } from '../readers/sweep';
import { Retell } from '../retells/retell.schema';
import { Sentence } from '../sentences/sentence.schema';
import { OAuthTicket } from './schemas/oauth-ticket.schema';
import { RefreshToken } from './schemas/refresh-token.schema';

/**
 * 익명으로 쓰던 독자가 로그인하면, 익명으로 쌓은 것을 로그인한 계정으로 옮긴다.
 * 새 소셜 계정이면 막 만든 빈 독자로 옮겨지고, 다른 기기에서 이미 쓰던 계정이면 그
 * 기록과 합쳐진다 — 어느 쪽이든 익명으로 담은 것은 사라지지 않는다.
 *
 * **옮기는 것은 익명 독자에서만이다.** 소셜 계정이 붙은 독자는 남의 것을 받을 수는
 * 있어도 넘겨주지 않는다 — 로그인한 채 다른 계정으로 들어갔다고 기록이 옮겨 가면 안 된다.
 *
 * **표현은 합친다.** `(readerId, term)`이 유일해서 같은 표현을 그냥 옮기면 부딪힌다.
 * 이미 있는 표현에 익명 쪽의 만남을 이어 붙이고, 그 표현을 가리키던 질문과 헷갈리는 짝도
 * 이어 붙인 쪽으로 돌린다 — 재회는 이 인덱스가 만든다(`apps/backend/AGENTS.md`).
 *
 * **익명 독자 문서는 맨 마지막에 지운다.** 계정 삭제와 같은 이유다 — 몽고가 단일 서버면
 * 트랜잭션이 없어 중간에 끊길 수 있는데, 익명 독자가 남아 있으면 다음 로그인에서 이어서
 * 옮긴다. 그래서 몇 번을 불러도 결과가 같다.
 */
@Injectable()
export class ReaderMergeService {
  private readonly log = new Logger(ReaderMergeService.name);

  constructor(
    @InjectModel(Reader.name) private readonly readers: Model<Reader>,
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
    @InjectModel(Garden.name) private readonly gardens: Model<Garden>,
    @Inject(GARDEN_RULES) private readonly rules: GardenRules,
    private readonly departures: Departures,
  ) {}

  async absorb(anonymousId: string, intoId: string): Promise<void> {
    if (anonymousId === intoId) return;
    if (!Types.ObjectId.isValid(anonymousId)) return;

    const anonymous = await this.readers.findById(anonymousId);
    if (!anonymous || anonymous.accounts.length > 0) return;

    const from = new Types.ObjectId(anonymousId);
    const into = new Types.ObjectId(intoId);

    /**
     * 이번 달 질문 사용량은 질문을 옮기기 **전에** 양쪽 다 세어 둔다. 옮긴 뒤에 세면 익명
     * 쪽은 0이 되고, 로그인한 쪽은 옮겨 온 질문까지 세어서 아래에서 한 번 더 더해진다.
     */
    const now = new Date();
    const models = { readers: this.readers, asks: this.asks };
    const carried = await readUsage(models, from, now);
    await readUsage(models, into, now);

    await this.move(from, into);

    /**
     * 익명으로 쓴 몫은 로그인한 계정에 더한다 — 안 그러면 로그인이 몫을 새로 받는 길이
     * 된다. 더한 뒤 익명 쪽을 지워서 다시 돌 때 두 번 더하지 않는다. 그 사이에 끊기면 한 번
     * 더 더해질 수 있지만, 넉넉하게 세는 쪽이다.
     */
    if (carried.spent > 0 || carried.batches > 0) {
      await this.readers.updateOne(
        { _id: into, 'askUsage.month': monthKey(now) },
        {
          $inc: {
            'askUsage.spent': carried.spent,
            'askUsage.batches': carried.batches,
          },
        },
      );
      await this.readers.updateOne({ _id: from }, { $unset: { askUsage: 1 } });
    }

    if (anonymous.booksFinished > 0) {
      await this.readers.updateOne(
        { _id: into },
        { $inc: { booksFinished: anonymous.booksFinished } },
      );
    }

    await Promise.all([
      this.refreshTokens.deleteMany({ readerId: from }),
      this.tickets.deleteMany({ readerId: from }),
    ]);
    this.departures.merged(anonymousId, intoId);
    await this.readers.deleteOne({ _id: from });
    /** 옮긴 뒤 익명 독자가 사라지기 전에 적은 것까지. 그보다 늦은 것은 적은 요청이 옮긴다. */
    await this.moveLeftovers(anonymousId, intoId);

    this.log.log(`익명 독자를 합쳤어요: ${anonymousId} → ${intoId}`);
  }

  /**
   * 이미 합친 익명 독자의 이름으로 늦게 적힌 것을 마저 옮긴다. 옮길 것이 없으면 아무 일도 없고,
   * 여럿이 함께 불러도 잃지 않는다. **실패해도 던지지 않는다** — 익명 독자가 없어 다시 시도할 길이
   * 없고, 로그인이나 담기까지 실패로 만들 일이 아니다. 옮기지 못한 것은 지우지 않고 남겨 둔다.
   */
  async moveLeftovers(anonymousId: string, intoId: string): Promise<void> {
    const into = new Types.ObjectId(intoId);
    try {
      await this.move(new Types.ObjectId(anonymousId), into);
      if (await this.readers.exists({ _id: into }).read('primary')) return;
    } catch (error) {
      this.log.error(
        `합친 독자의 것이 남았을 수 있어요: ${error instanceof Error ? error.name : '?'}`,
      );
      return;
    }
    /** 합치는 사이 계정을 지웠으면 옮긴 것이 주인 없이 남는다 */
    await sweep(
      {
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
      },
      into,
      this.log,
    );
  }

  /** 독자의 기록을 모두 옮긴다. 도중에 끊기거나 함께 불려도 다시 하면 이어진다. */
  private async move(from: Types.ObjectId, into: Types.ObjectId) {
    await this.mergeItems(from, into);

    /** 홈에 고정하는 책은 한 권뿐이다 — 옮겨 온 책은 고정을 풀고 원래 계정의 고정을 지킨다 */
    await this.books.updateMany(
      { readerId: from },
      { $set: { readerId: into, pinned: false } },
    );
    await Promise.all([
      this.sentences.updateMany(
        { readerId: from },
        { $set: { readerId: into } },
      ),
      this.asks.updateMany({ readerId: from }, { $set: { readerId: into } }),
      this.retells.updateMany({ readerId: from }, { $set: { readerId: into } }),
      this.moveLogs(from, into),
    ]);
    await this.mergeDays(from, into);
    await mergeGardens(this.gardens, this.rules, from, into);
  }

  /**
   * 쪽수를 옮긴다. (readerId, bookId, day)가 유일해서, 책을 옮긴 뒤 늦게 적은 쪽수는 이미 옮긴 줄과
   * 부딪힌다 — 그때만 한 줄씩 보고 쪽수를 더한다.
   */
  private async moveLogs(
    from: Types.ObjectId,
    into: Types.ObjectId,
  ): Promise<void> {
    const mine = { readerId: from };
    const theirs = { $set: { readerId: into } };
    try {
      await this.logs.updateMany(mine, theirs);
      return;
    } catch (error) {
      if (!isDuplicate(error)) throw error;
    }
    for (const { _id, bookId, day } of await this.logs.find(mine)) {
      try {
        await this.logs.updateOne({ _id, ...mine }, theirs);
      } catch (error) {
        if (!isDuplicate(error)) throw error;
        /** 지운 쪽만 더한다 — 여럿이 함께 옮겨도 두 번 더하지 않는다 */
        const late = await this.logs.findOneAndDelete({ _id, ...mine });
        if (!late) continue;
        await this.logs.updateOne(
          { readerId: into, bookId, day },
          { $inc: { pages: late.pages } },
          { upsert: true },
        );
      }
    }
  }

  /**
   * 읽은 날을 합친다. (readerId, day)가 유일해서 줄째 옮기면 같은 날에 부딪힌다 — 표시를 하나씩
   * 옮겨 달고 익명 쪽 줄을 지운다. 이미 있는 표시는 다시 달리지 않아서 끊겨도 이어서 할 수 있다.
   */
  private async mergeDays(
    from: Types.ObjectId,
    into: Types.ObjectId,
  ): Promise<void> {
    for (const { _id, day, marks } of await this.days.find({
      readerId: from,
    })) {
      for (const { source, bookId, recordedAt } of marks) {
        await addMark(this.days, into, day, { source, bookId, recordedAt });
      }
      /** 그 사이 표시가 더 달렸으면 두고, 단 쪽이 다시 옮긴다(`LateWritesInterceptor`) */
      await this.days.deleteOne({ _id, marks: { $size: marks.length } });
    }
  }

  /**
   * 같은 표제형이 이미 있으면 만남을 이어 붙이고 익명 쪽 표현을 지운다. 없으면 표현째
   * 옮긴다. 뜻과 상태는 원래 계정 것을 그대로 둔다 — 그쪽이 더 오래 다듬어 온 것이다.
   */
  private async mergeItems(
    from: Types.ObjectId,
    into: Types.ObjectId,
  ): Promise<void> {
    const mine = await this.items.find({ readerId: from });

    for (const item of mine) {
      const existing = await this.items.findOne({
        readerId: into,
        term: item.term,
      });

      if (!existing) {
        await this.items.updateOne(
          { _id: item._id, readerId: from },
          { $set: { readerId: into } },
        );
        continue;
      }

      /** 중간에 끊겼다 다시 돌 때 같은 만남이 두 번 붙지 않게 — 이미 붙은 문장은 건너뛴다 */
      const known = new Set(
        existing.encounters.map((met) => met.sentenceId.toString()),
      );
      const fresh = item.encounters.filter(
        (met) => !known.has(met.sentenceId.toString()),
      );
      if (fresh.length) {
        await this.items.updateOne(
          { _id: existing._id },
          { $push: { encounters: { $each: fresh } } },
        );
      }
      await this.asks.updateMany(
        { 'picks.itemId': item._id },
        { $set: { 'picks.$[pick].itemId': existing._id } },
        { arrayFilters: [{ 'pick.itemId': item._id }] },
      );
      await this.items.updateMany(
        { 'confusedWith.itemId': item._id },
        { $set: { 'confusedWith.itemId': existing._id } },
      );
      /** `existing`이 함께 부른 다른 쪽이 방금 옮긴 이 표현일 수 있다 — 아직 익명의 것일 때만 지운다 */
      await this.items.deleteOne({
        _id: item._id,
        readerId: from,
        encounters: { $size: item.encounters.length },
      });
    }
  }
}

const isDuplicate = (error: unknown) =>
  (error as { code?: number }).code === 11000;
