import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { setTimeout as sleep } from 'node:timers/promises';
import { Ask } from '../asks/ask.schema';
import { assertPageInBook } from '../common/page-in-book';
import { dayIn, type Day } from '../common/time-zone';
import { Garden } from '../garden/garden.schema';
import { forgetBookInGarden } from '../garden/garden.store';
import { LexicalItem } from '../items/lexical-item.schema';
import { ReadingService } from '../reading/reading.service';
import { Sentence } from '../sentences/sentence.schema';
import { Book, type BookDocument, type Correction } from './book.schema';
import { hasCoverArt, missingCoverArts } from './cover-art';
import type {
  CreateBookDto,
  ListBooksQuery,
  UpdateBookDto,
} from './dto/book.dto';

/** 잠금을 쥔 서버가 꺼졌을 때 풀리는 시간. 한 번 고치는 일은 이보다 훨씬 짧다. */
const LOCK_MS = 5_000;
/** 차례를 기다리는 시간. 이만큼 기다렸으면 남은 잠금을 무시하고 가져온다. */
const LOCK_WAIT_MS = 6_000;

/**
 * 줄인 그날, 그 뒤로 진도가 그대로일 때만 쓸 수 있다. 며칠 뒤 그 쪽을 지나가는 것은 읽은
 * 것이고, 옛 서버가 그 사이 진도를 옮겼으면 기록도 달라져 있다.
 */
function liveCorrection(book: Book, today: Day): Correction | undefined {
  const { correction, currentPage } = book;
  return correction?.day === today && correction.to === currentPage
    ? correction
    : undefined;
}

/** `page`로 옮기는 것이 마지막에 줄인 것을 되돌리는 일이면 그 줄인 일 */
function undoOf(book: Book, page: number, today: Day): Correction | undefined {
  const correction = liveCorrection(book, today);
  return correction && page >= correction.page ? correction : undefined;
}

@Injectable()
export class BooksService {
  private readonly log = new Logger(BooksService.name);

  constructor(
    @InjectModel(Book.name) private readonly books: Model<Book>,
    @InjectModel(Sentence.name) private readonly sentences: Model<Sentence>,
    @InjectModel(LexicalItem.name) private readonly items: Model<LexicalItem>,
    @InjectModel(Ask.name) private readonly asks: Model<Ask>,
    private readonly reading: ReadingService,
    @InjectModel(Garden.name) private readonly gardens: Model<Garden>,
  ) {}

  /**
   * 등록하면서 적은 '지금 몇 쪽'은 **시작한 쪽**이다. 200쪽까지 읽던 책을 들였다고 오늘
   * 200쪽을 읽은 것이 아니라서, 읽은 양에도 읽은 날에도 넣지 않는다.
   */
  async create(readerId: string, dto: CreateBookDto): Promise<BookDocument> {
    assertPageInBook({ pages: dto.pages }, dto.currentPage || undefined);

    const owner = new Types.ObjectId(readerId);
    const book = await this.books.create({
      ...dto,
      readerId: owner,
      startPage: dto.currentPage ?? 0,
    });
    /** 책은 이미 담겼다 — 오류를 주면 독자가 한 번 더 눌러 두 권이 된다 */
    return this.withCoverArts(
      owner,
      book,
      async () =>
        (await this.books.findOne({ _id: book._id, readerId: owner })) ?? book,
    );
  }

  async list(
    readerId: string,
    query: ListBooksQuery = {},
  ): Promise<BookDocument[]> {
    const filter: Record<string, unknown> = {
      readerId: new Types.ObjectId(readerId),
    };
    if (query.finished !== undefined) {
      filter.finishedAt = query.finished ? { $ne: null } : null;
    }
    /** `statusOf`와 같은 규칙 — 다 읽은 날이 있으면 그만 읽은 날은 보지 않는다 */
    const byStatus = {
      reading: { finishedAt: null, stoppedAt: null },
      finished: { finishedAt: { $ne: null } },
      stopped: { finishedAt: null, stoppedAt: { $ne: null } },
    };
    const read = () =>
      this.books
        .find({ $and: [filter, query.status ? byStatus[query.status] : {}] })
        .sort({ createdAt: -1 })
        .exec();
    const books = await read();
    if (books.every(hasCoverArt)) return books;
    return this.withCoverArts(filter.readerId as Types.ObjectId, books, read);
  }

  /**
   * 번호를 채우고 다시 읽는다. 그림을 못 골랐다고 책을 더하거나 보는 일을 막지 않는다 — 어디서
   * 실패하든 이미 가진 것(`known`)을 돌려주고, 번호는 다음 목록에서 채운다.
   */
  private async withCoverArts<T>(
    owner: Types.ObjectId,
    known: T,
    read: () => Promise<T>,
  ): Promise<T> {
    try {
      await this.fillCoverArts(owner);
      return await read();
    } catch (error) {
      this.log.error(`그림 표지를 고르지 못했어요: ${String(error)}`);
      return known;
    }
  }

  /**
   * 번호가 없는 책에 그림 표지의 번호를 적는다.
   *
   * **책을 먼저 담고 나서 고른다.** 동시에 더한 두 권도 같은 책장을 보고 같은 차례로 고르므로
   * 서로 다른 그림이 되고, 먼저 적은 번호가 이긴다.
   */
  private async fillCoverArts(owner: Types.ObjectId): Promise<void> {
    const books = await this.books
      .find({ readerId: owner }, { title: 1, author: 1, cover: 1, coverArt: 1 })
      .sort({ createdAt: 1, _id: 1 });
    const arts = missingCoverArts(books);
    if (!arts.size) return;
    await this.books.bulkWrite(
      [...arts].map(([id, coverArt]) => ({
        updateOne: {
          /** null은 값이 없는 것과 null에 모두 맞는다 */
          filter: { _id: new Types.ObjectId(id), coverArt: null },
          update: { $set: { coverArt } },
          /** 독자가 책을 고친 것이 아니다 */
          timestamps: false,
        },
      })),
    );
  }

  async find(readerId: string, id: string): Promise<BookDocument> {
    const book = await this.books.findOne({
      _id: id,
      readerId: new Types.ObjectId(readerId),
    });
    if (!book) throw new NotFoundException('그 책을 찾지 못했어요.');
    return book;
  }

  /**
   * 읽은 데까지 표시를 옮기면 그 차이가 곧 오늘 읽은 양이다. 따로 적게 하지
   * 않는 이유는, 읽고 나서 한 번 더 적게 만들면 아무도 적지 않기 때문이다.
   *
   * 진도를 옮겼는데 마지막으로 읽은 날을 주지 않았으면 오늘로 찍는다 —
   * 방금 읽었다는 뜻이니까.
   */
  update(
    readerId: string,
    id: string,
    dto: UpdateBookDto,
    zone: string,
    now = new Date(),
  ): Promise<BookDocument> {
    const apply = () => this.applyUpdate(readerId, id, dto, zone, now);
    return dto.currentPage === undefined
      ? apply()
      : this.inTurn(readerId, id, apply);
  }

  /**
   * 한 책의 진도를 한 번에 하나씩만 고친다.
   *
   * 진도와 읽은 양은 다른 컬렉션에 있어 한 번에 바꿀 수 없다. 20쪽과 10쪽이 동시에 오면,
   * 덜어내는 쪽이 아직 쌓이지 않은 기록을 찾지 못하고 지나가 합이 어긋난다. 단독으로 도는
   * 몽고에는 트랜잭션이 없어서 책 문서에 잠금을 건다 — 서버가 여럿이어도 차례가 지켜진다.
   *
   * **잠금 때문에 저장을 거절하지 않는다.** 오래 기다렸으면 잠금을 넘겨받아 그대로 고친다.
   * 읽은 양이 어긋날 수 있는 것보다 진도를 못 고치는 것이 나쁘다.
   */
  private async inTurn<T>(
    readerId: string,
    id: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const mine = { _id: id, readerId: new Types.ObjectId(readerId) };
    const key = new Types.ObjectId();
    const giveUpAt = Date.now() + LOCK_WAIT_MS;

    for (;;) {
      const now = Date.now();
      const free = { 'progressLock.until': { $not: { $gt: new Date(now) } } };
      const taken = await this.books.updateOne(
        now < giveUpAt ? { ...mine, ...free } : mine,
        { $set: { progressLock: { key, until: new Date(now + LOCK_MS) } } },
        { timestamps: false },
      );
      if (taken.matchedCount) break;
      /** 기다리는 사이 지워졌거나 처음부터 없는 책이면 404다 */
      await this.find(readerId, id);
      await sleep(15 + Math.random() * 25);
    }

    try {
      return await work();
    } finally {
      /** 풀지 못해도 고친 것은 그대로다 — 잠금은 시간이 지나면 풀린다 */
      await this.books
        .updateOne(
          { ...mine, 'progressLock.key': key },
          { $unset: { progressLock: 1 } },
          { timestamps: false },
        )
        .catch(() => undefined);
    }
  }

  private async applyUpdate(
    readerId: string,
    id: string,
    dto: UpdateBookDto,
    zone: string,
    now: Date,
  ): Promise<BookDocument> {
    const current = await this.books
      .findOne({ _id: id, readerId: new Types.ObjectId(readerId) })
      .select('+correction');
    if (!current) throw new NotFoundException('그 책을 찾지 못했어요.');
    const mine = { _id: current._id, readerId: current.readerId };
    /**
     * `pages: null`은 '전체 쪽수를 모른다'로 되돌리는 것이다. 빼고 보내면 '안 고침'이라
     * 둘을 가른다 — 한때 앱이 비운 칸을 빼고 보내서, 쪽수를 지워도 예전 값이 남았다.
     * (DTO의 타입은 등록과 같이 쓰느라 null을 적지 않는다. `@IsOptional`이 null을 들인다.)
     */
    const clearPages = (dto as { pages?: number | null }).pages === null;
    /** 쪽수를 함께 고치는 중이면 새 쪽수로, 지우는 중이면 따지지 않고, 아니면 있던 쪽수로 */
    assertPageInBook(
      { pages: clearPages ? undefined : (dto.pages ?? current.pages) },
      dto.currentPage || undefined,
    );
    const page = dto.currentPage;
    /** 줄인 것을 되돌리는 중이면 줄이기 전의 쪽을 넘은 만큼만 새로 읽은 것이다 */
    const undo =
      page === undefined ? undefined : undoOf(current, page, dayIn(now, zone));
    const forward =
      page !== undefined && page > (undo?.page ?? current.currentPage);

    const set: Record<string, unknown> = { ...dto };
    const unset: Record<string, 1> = {};
    if (clearPages) {
      delete set.pages;
      unset.pages = 1;
    }
    if (forward && !dto.lastReadAt) set.lastReadAt = now;
    /** 그만 읽던 책을 더 읽었으면 다시 읽는 중이고, 다 읽었으면 그만 읽은 책이 아니다 */
    if (forward || dto.finishedAt) unset.stoppedAt = 1;
    if (page !== undefined && page > current.currentPage) unset.correction = 1;
    /**
     * 시작한 쪽보다 앞으로 고쳤으면 거기서 시작한 것이다. 지금 쪽이 시작한 쪽보다 앞인 책
     * (옛 서버가 고친 책)은 지금 쪽에서 시작한 것으로 본다. 없는 책(옛 책)에는 만들지 않는다.
     */
    if (page !== undefined && current.startPage !== undefined) {
      set.startPage =
        undo?.startPage ??
        Math.min(current.startPage, current.currentPage, page);
    }

    /** 고치기 **전의** 문서를 받아 그 쪽수와의 차이를 읽은 양으로 센다 */
    const before = await this.books.findOneAndUpdate(
      mine,
      {
        $set: set,
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      },
      { returnDocument: 'before', projection: '+correction' },
    );
    if (!before) throw new NotFoundException('그 책을 찾지 못했어요.');

    /** 고정은 한 권뿐 — 이 책을 고정하면 다른 책의 고정을 푼다 */
    if (dto.pinned) {
      await this.books.updateMany(
        { readerId: mine.readerId, _id: { $ne: mine._id } },
        { pinned: false },
      );
    }

    if (page !== undefined)
      await this.follow(readerId, before, page, zone, now);
    return this.find(readerId, id);
  }

  /** 진도가 `page`로 옮겨 간 만큼 읽은 양을 맞춘다. `book`은 옮기기 전의 책이다. */
  private async follow(
    readerId: string,
    book: BookDocument,
    page: number,
    zone: string,
    now: Date,
  ): Promise<void> {
    const today = dayIn(now, zone);
    const undo = undoOf(book, page, today);
    if (undo) {
      await this.reading.restore(readerId, book.id, undo.trimmed);
      await this.reading.record(readerId, book.id, page - undo.page, zone, now);
      return;
    }
    if (page >= book.currentPage) {
      await this.reading.record(
        readerId,
        book.id,
        page - book.currentPage,
        zone,
        now,
      );
      return;
    }

    /** 시작한 쪽 아래로는 덜어낼 것이 없다 — 앱 밖에서 읽었거나 지난번에 읽은 쪽이다 */
    const start = Math.min(book.startPage ?? 0, book.currentPage);
    const trimmed = await this.reading.record(
      readerId,
      book.id,
      Math.max(page, start) - book.currentPage,
      zone,
      now,
    );
    /** 같은 날 잇달아 줄였으면 맨 처음 줄이기 전으로 되돌릴 수 있게 이어 적는다 */
    const earlier = liveCorrection(book, today);
    const correction: Correction = {
      day: today,
      page: earlier?.page ?? book.currentPage,
      startPage: earlier
        ? earlier.startPage
        : book.startPage === undefined
          ? undefined
          : start,
      to: page,
      trimmed: [...(earlier?.trimmed ?? []), ...trimmed],
    };
    await this.books.updateOne(
      { _id: book._id, readerId: book.readerId, currentPage: page },
      { $set: { correction } },
    );
  }

  /** 다 읽음. 진도는 옮기지 않는다 — 예전에 다 읽은 책을 꽂을 때 오늘 읽은 쪽이 되면 안 된다. */
  async finish(readerId: string, id: string): Promise<BookDocument> {
    const { _id, readerId: owner } = await this.find(readerId, id);
    await this.books.updateOne(
      { _id, readerId: owner, finishedAt: null },
      {
        $set: { finishedAt: new Date(), pinned: false },
        $unset: { stoppedAt: 1 },
      },
    );
    return this.find(readerId, id);
  }

  /** 그만 읽기. 문장도 읽은 기록도 그대로 두고 '읽는 중'에서만 내린다. */
  async stop(readerId: string, id: string): Promise<BookDocument> {
    const { _id, readerId: owner } = await this.find(readerId, id);
    await this.books.updateOne(
      { _id, readerId: owner, finishedAt: null, stoppedAt: null },
      { $set: { stoppedAt: new Date(), pinned: false } },
    );
    const book = await this.find(readerId, id);
    if (book.finishedAt) throw new BadRequestException('다 읽은 책이에요.');
    return book;
  }

  /** 멈춘 자리에서 다시 읽는 중으로 — '다 읽음'이나 '그만 읽기'를 되돌릴 때도 쓴다 */
  async resume(readerId: string, id: string): Promise<BookDocument> {
    const { _id, readerId: owner } = await this.find(readerId, id);
    await this.books.updateOne(
      { _id, readerId: owner },
      { $unset: { finishedAt: 1, stoppedAt: 1 } },
    );
    return this.find(readerId, id);
  }

  /**
   * 다 읽은 책을 처음부터 다시 읽는다. 지난 완독은 `pastReads`로 옮기고, 읽은 쪽 기록은
   * 건드리지 않는다. 다 읽은 책이 아니면 아무 일도 하지 않는다 — 두 번 눌러도 진도가 또
   * 0이 되지 않는다.
   */
  reread(readerId: string, id: string): Promise<BookDocument> {
    return this.inTurn(readerId, id, () => this.applyReread(readerId, id));
  }

  private async applyReread(
    readerId: string,
    id: string,
  ): Promise<BookDocument> {
    const book = await this.find(readerId, id);
    if (!book.finishedAt) return book;
    await this.books.updateOne(
      { _id: book._id, readerId: book.readerId, finishedAt: book.finishedAt },
      {
        $push: {
          pastReads: { startedAt: book.startedAt, finishedAt: book.finishedAt },
        },
        $set: { currentPage: 0, startPage: 0, startedAt: new Date() },
        $unset: { finishedAt: 1, stoppedAt: 1, correction: 1 },
      },
    );
    return this.find(readerId, id);
  }

  /**
   * 책을 지우면 그 책에서 옮겨 적은 문장도 함께 사라진다. 문장이 사라지면
   * 그 문장을 가리키던 만남도 지워야 하고, 만남이 하나도 남지 않은 어휘 항목은
   * 그때 함께 지운다 — 어디서 만났는지 말할 수 없는 항목은 서랍에서 할 말이
   * 없기 때문이다. 그 책의 쪽수 기록도 지우지만, 읽은 날은 남는다.
   * 이 책으로 놓은 집도 남고, 어느 책이었는지만 지운다.
   */
  remove(readerId: string, id: string): Promise<{ deletedSentences: number }> {
    return this.inTurn(readerId, id, () => this.applyRemove(readerId, id));
  }

  private async applyRemove(
    readerId: string,
    id: string,
  ): Promise<{ deletedSentences: number }> {
    const book = await this.find(readerId, id);
    const owner = new Types.ObjectId(readerId);

    const sentenceIds = await this.sentences
      .find({ bookId: book._id, readerId: owner })
      .distinct('_id');

    await this.items.updateMany(
      { readerId: owner, 'encounters.sentenceId': { $in: sentenceIds } },
      { $pull: { encounters: { sentenceId: { $in: sentenceIds } } } },
    );
    await this.items.deleteMany({ readerId: owner, encounters: { $size: 0 } });
    /** 문장에 대고 물은 질문도 — 남겨두면 글 없는 질문이 '기다리는 문장'에 선다 */
    await this.asks.deleteMany({
      readerId: owner,
      sentenceId: { $in: sentenceIds },
    });
    await this.sentences.deleteMany({ _id: { $in: sentenceIds } });
    await this.reading.forgetBook(readerId, String(book._id));
    /** 앞의 것은 끊겨도 다시 할 수 있게, 뒤의 것은 그 사이 놓인 집을 위해서다 */
    await forgetBookInGarden(this.gardens, owner, book._id);
    await this.books.deleteOne({ _id: book._id });
    await forgetBookInGarden(this.gardens, owner, book._id);

    return { deletedSentences: sentenceIds.length };
  }
}
