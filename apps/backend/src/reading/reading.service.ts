import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Book, type Genre, type TrimmedPages } from '../books/book.schema';
import { addDays, dayIn, daysFrom, type Day } from '../common/time-zone';
import { Reader } from '../readers/reader.schema';
import {
  addMark,
  READING_SOURCES,
  ReadingDay,
  type ReadingSource,
} from './reading-day.schema';
import {
  dayOfLog,
  LOG_DAY,
  logDayOf,
  logWindow,
  ReadingLog,
} from './reading-log.schema';

export type ReadingDayView = {
  day: Day;
  /**
   * 1.0.2까지의 앱이 읽는 값. 그 앱은 이걸 기기의 시간대로 바꿔 날짜를 꺼내므로, 기기가
   * 어디에 있든 같은 날이 나오도록 그날의 UTC 정오를 준다.
   */
  date: Date;
  pages: number;
  /** 쪽수가 0이어도 버튼이나 문장으로 읽은 날일 수 있다 */
  read: boolean;
  sources: ReadingSource[];
};
export type GenreStat = { genre: Genre | '장르 없음'; pages: number };
/** 달력이 오갈 수 있는 달 — 둘 다 그 달 1일 */
export type ReadingRange = { first: Date; last: Date };

export type ReadingWeek = {
  today: Day;
  /** 월요일부터 오늘까지가 아니라, 늘 이레치를 준다 */
  days: ReadingDayView[];
  /** 이번 이레 중 읽은 날 수 — 쪽수가 없는 날도 센다 */
  readDays: number;
  /** 지난 이레 중 아직 비어 있어 채울 수 있는 날. 오늘은 들지 않는다. */
  fillable: Day[];
  /** 이번 이레 중 **쪽수가 있는** 날 수. 1.0.2까지의 앱이 쓰는 값이라 뜻을 바꾸지 않는다. */
  daysRead: number;
  /** 오늘(또는 어제)까지 쪽수가 이어진 연속 일수 — 1.0.2까지의 앱이 쓴다 */
  streak: number;
};

/** 이레를 보여준다 — 한 달은 훑는 그림이 되고, 사흘은 흐름이 안 보인다 */
const WINDOW = 7;
/** 연속을 거슬러 볼 만큼만 */
const LOOKBACK = 400;
/** 며칠 전까지 채울 수 있는지 */
export const BACKFILL_DAYS = 7;

/** 어느 책에 쪽수를 적은 하루. 책과 하루마다 하나다. */
export type PagesDay = { day: Day; at?: Date };

@Injectable()
export class ReadingService {
  private readonly log = new Logger(ReadingService.name);

  constructor(
    @InjectModel(ReadingLog.name) private readonly logs: Model<ReadingLog>,
    @InjectModel(Book.name) private readonly books: Model<Book>,
    @InjectModel(Reader.name) private readonly readers: Model<Reader>,
    @InjectModel(ReadingDay.name) private readonly days: Model<ReadingDay>,
  ) {}

  /**
   * 달력이 오갈 수 있는 달. 앞끝은 가입한 달과 가장 이른 기록이 있는 달 중 이른 쪽이다 —
   * 지난 날을 채우거나 익명으로 쌓은 기록을 합치면 기록이 가입보다 앞설 수 있다. 뒤끝은
   * 이번 달과 마지막 기록이 있는 달 중 늦은 쪽이다.
   */
  async range(
    readerId: string,
    zone: string,
    now = new Date(),
  ): Promise<ReadingRange> {
    const owner = new Types.ObjectId(readerId);
    const edgeLog = (order: 1 | -1) =>
      this.logs
        .findOne({ readerId: owner, pages: { $gt: 0 } }, { day: 1 })
        .sort({ day: order })
        .lean();
    const edgeDay = (order: 1 | -1) =>
      this.days
        .findOne({ readerId: owner, 'marks.0': { $exists: true } }, { day: 1 })
        .sort({ day: order })
        .lean();
    const [reader, firstLog, lastLog, firstDay, lastDay] = await Promise.all([
      this.readers
        .findById(owner, { createdAt: 1 })
        .lean<{ createdAt?: Date }>(),
      edgeLog(1),
      edgeLog(-1),
      edgeDay(1),
      edgeDay(-1),
    ]);

    /** 'YYYY-MM-DD'는 글자 순서가 곧 날짜 순서다 */
    const known = [
      dayIn(now, zone),
      dayIn(reader?.createdAt ?? now, zone),
      ...[firstLog, lastLog].flatMap((row) => (row ? [dayOfLog(row.day)] : [])),
      ...[firstDay, lastDay].flatMap((row) => (row ? [row.day] : [])),
    ].sort();

    return {
      first: noonOf(`${known[0].slice(0, 7)}-01`),
      last: noonOf(`${known[known.length - 1].slice(0, 7)}-01`),
    };
  }

  /**
   * 진도가 옮겨 간 만큼 읽은 양을 맞춘다. 같은 날 같은 책이면 한 줄에 쌓인다.
   *
   * **뒤로 가면 그만큼 덜어낸다.** 67쪽으로 잘못 적었다가 30쪽으로 고치면 읽은 쪽도 37쪽
   * 줄어야 한다 — 그대로 두면 '67쪽 읽었어요'가 통계에 남는다. 한 책의 이번 기록을 모두 더한
   * 값은 늘 그 책의 `현재 쪽 - 시작한 쪽`을 따라간다. 덜어내는 순서는 **가장 최근 날부터**다 —
   * 방금 잘못 적은 것을 먼저 되돌리고, 그 날의 기록이 모자라면 그 전날로 거슬러 간다.
   *
   * 부르는 쪽(`BooksService.update`)이 시작한 쪽보다 더 덜어내지 않게 막는다. 여기서는 알 수
   * 없는 일이다 — 다시 읽는 책이면 그 아래는 지난번에 읽은 기록이다.
   *
   * 덜어낸 것을 돌려준다. 잘못 줄인 것이면 `restore`로 되살린다.
   */
  async record(
    readerId: string,
    bookId: string,
    pages: number,
    zone: string,
    now = new Date(),
  ): Promise<TrimmedPages[]> {
    if (pages === 0) return [];
    const owner = new Types.ObjectId(readerId);
    const book = new Types.ObjectId(bookId);
    const today = dayIn(now, zone);
    if (pages < 0) return this.trim(owner, book, -pages, today);

    await this.logs.updateOne(
      { readerId: owner, bookId: book, day: logDayOf(today) },
      { $inc: { pages } },
      { upsert: true },
    );
    await addMark(this.days, owner, today, {
      source: 'pages',
      bookId: book,
      recordedAt: now,
    });
    return [];
  }

  /** 덜어낸 쪽수를 원래 날에 되살린다. 덜어내며 뗀 오늘의 표시도 다시 단다. */
  async restore(
    readerId: string,
    bookId: string,
    trimmed: TrimmedPages[],
  ): Promise<void> {
    const owner = new Types.ObjectId(readerId);
    const book = new Types.ObjectId(bookId);
    for (const { day, pages, recordedAt } of trimmed) {
      await this.logs.updateOne(
        { readerId: owner, bookId: book, day },
        { $inc: { pages } },
        { upsert: true },
      );
      await addMark(this.days, owner, dayOfLog(day), {
        source: 'pages',
        bookId: book,
        recordedAt,
      });
    }
  }

  /**
   * 가장 최근 날의 기록부터 `pages`만큼 덜어낸다. 0이 된 줄은 지운다.
   *
   * 오늘 적은 것을 다 되돌리면 오늘의 쪽수 표시도 뗀다 — 오타로 읽은 날이 생기면 안 된다.
   * **지난 날의 표시는 떼지 않는다.** 쪽수가 틀렸을 뿐 그날 읽은 것까지 없던 일이 되지는
   * 않는다. 표시가 생기기 전의 기록이면 지우기 전에 표시로 옮겨 적는다.
   */
  private async trim(
    readerId: Types.ObjectId,
    bookId: Types.ObjectId,
    pages: number,
    today: Day,
  ): Promise<TrimmedPages[]> {
    const rows = await this.logs
      .find({ readerId, bookId, pages: { $gt: 0 } })
      .sort({ day: -1 })
      .lean<LogRow[]>();

    const trimmed: TrimmedPages[] = [];
    let left = pages;
    for (const row of rows) {
      if (left <= 0) break;
      const take = Math.min(row.pages, left);
      if (take === row.pages) {
        const day = dayOfLog(row.day);
        if (day === today) {
          await this.days.updateOne(
            { readerId, day },
            { $pull: { marks: { source: 'pages', bookId } } },
          );
        } else {
          await this.keepDay(readerId, bookId, row);
        }
        await this.logs.deleteOne({ _id: row._id });
      } else {
        await this.logs.updateOne({ _id: row._id }, { $inc: { pages: -take } });
      }
      trimmed.push({
        day: row.day,
        pages: take,
        recordedAt: row.createdAt ?? row.day,
      });
      left -= take;
    }
    return trimmed;
  }

  /** 쪽수 기록이 사라져도 그날 읽었다는 사실은 남긴다 */
  private keepDay(
    readerId: Types.ObjectId,
    bookId: Types.ObjectId,
    row: LogRow,
  ): Promise<void> {
    return addMark(this.days, readerId, dayOfLog(row.day), {
      source: 'pages',
      bookId,
      recordedAt: row.createdAt ?? row.day,
    });
  }

  /**
   * 책을 지우면 그 책의 쪽수도 지운다. 남겨두면 주인 없는 쪽수가 되어 장르 통계에서
   * '장르 없음'으로 잡힌다. 읽은 날은 남긴다 — 책을 치웠다고 그날 안 읽은 것이 되지 않는다.
   */
  async forgetBook(readerId: string, bookId: string): Promise<void> {
    const owner = new Types.ObjectId(readerId);
    const book = new Types.ObjectId(bookId);
    const rows = await this.logs
      .find({ readerId: owner, bookId: book, pages: { $gt: 0 } })
      .lean<LogRow[]>();
    for (const row of rows) await this.keepDay(owner, book, row);
    await this.logs.deleteMany({ readerId: owner, bookId: book });
  }

  /**
   * 쪽수 없이 읽은 날로 표시한다. 오늘이면 '오늘 조금 읽었어요', 지난 이레면 채우기다 —
   * 어느 쪽인지는 앱이 아니라 서버가 정한다. 그래야 채운 날을 제때 적은 날로 세지 않는다.
   */
  async markDay(
    readerId: string,
    day: Day,
    zone: string,
    bookId?: string,
    now = new Date(),
  ): Promise<ReadingDayView> {
    const owner = new Types.ObjectId(readerId);
    const ago = daysFrom(day, dayIn(now, zone));
    if (ago < 0) throw new BadRequestException('아직 오지 않은 날이에요.');
    if (ago > BACKFILL_DAYS) {
      throw new BadRequestException(
        `지난 ${BACKFILL_DAYS}일까지만 채울 수 있어요.`,
      );
    }

    if (bookId) {
      const mine = { _id: bookId, readerId: owner };
      /** 오늘 읽었으면 그만 읽던 책도 다시 읽는 중이다 — 진도를 옮길 때와 같다 */
      const book =
        ago === 0
          ? await this.books.findOneAndUpdate(mine, {
              $set: { lastReadAt: now },
              $unset: { stoppedAt: 1 },
            })
          : await this.books.exists(mine);
      if (!book) throw new NotFoundException('그 책을 찾지 못했어요.');
    }

    await addMark(this.days, owner, day, {
      source: ago === 0 ? 'button' : 'backfill',
      recordedAt: now,
    });
    return this.day(owner, day);
  }

  /** 독자가 직접 누른 표시만 뗀다. 쪽수나 문장으로도 표시된 날이면 읽은 날로 남는다. */
  async unmarkDay(readerId: string, day: Day): Promise<ReadingDayView> {
    const owner = new Types.ObjectId(readerId);
    await this.days.updateOne(
      { readerId: owner, day },
      { $pull: { marks: { source: { $in: ['button', 'backfill'] } } } },
    );
    return this.day(owner, day);
  }

  /**
   * 책에서 문장을 담은 날도 읽은 날이다. **실패해도 던지지 않는다** — 문장은 이미 담겼고,
   * 담는 일은 실패하지 않아야 한다(ADR-0003).
   */
  async markSentence(
    readerId: string,
    zone: string,
    now = new Date(),
  ): Promise<void> {
    try {
      await addMark(this.days, new Types.ObjectId(readerId), dayIn(now, zone), {
        source: 'sentence',
        recordedAt: now,
      });
    } catch (error) {
      this.log.error(`읽은 날을 표시하지 못했어요: ${String(error)}`);
    }
  }

  async week(
    readerId: string,
    zone: string,
    now = new Date(),
  ): Promise<ReadingWeek> {
    const owner = new Types.ObjectId(readerId);
    const today = dayIn(now, zone);
    const [views, streak] = await Promise.all([
      this.views(owner, addDays(today, -BACKFILL_DAYS), today),
      this.streak(owner, today),
    ]);
    const days = views.slice(-WINDOW);

    return {
      today,
      days,
      readDays: days.filter((day) => day.read).length,
      fillable: views
        .filter((view) => view.day !== today && !view.read)
        .map((view) => view.day),
      daysRead: days.filter((day) => day.pages > 0).length,
      streak,
    };
  }

  /**
   * 그 달의 하루하루, 1일부터 마지막 날까지 — 읽은 날 달력이 쓴다.
   * 안 읽은 날도 0으로 채워서 준다 — 빈 날이 빠지면 달력의 칸이 밀린다.
   *
   * 이레보다 길게, 하지만 무한정 거슬러 보여주지 않는다. 달 하나가 '이번 달
   * 읽었나'를 보기 좋은 단위이고, 그 너머(작년 이맘때 등)는 이 화면이 답할
   * 질문이 아니다 — 이전·다음 버튼으로 달을 옮기면 늘 그 달 전체를 새로 받는다.
   */
  month(
    readerId: string,
    year: number,
    month: number,
  ): Promise<ReadingDayView[]> {
    /** 다음 달의 0일이 이 달의 마지막 날이다 */
    const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    return this.views(
      new Types.ObjectId(readerId),
      `${last.slice(0, 7)}-01`,
      last,
    );
  }

  /**
   * 그 해의 **읽은 날만**, 날짜순으로. 달력의 칸을 채우는 `month`와 달리 빈 날은 뺀다 — 한 해를
   * 이어진 땅 하나로 그리는 화면이라 빈 날이 필요 없다.
   */
  async year(readerId: string, year: number): Promise<ReadingDayView[]> {
    const days = await this.views(
      new Types.ObjectId(readerId),
      `${year}-01-01`,
      `${year}-12-31`,
    );
    return days.filter((day) => day.read);
  }

  /** 지금까지 읽은 날 전부, 오래된 날부터 */
  async readDays(readerId: string): Promise<Day[]> {
    const owner = new Types.ObjectId(readerId);
    const [logged, marked] = await Promise.all([
      this.logs.aggregate<{ _id: Day }>([
        { $match: { readerId: owner, pages: { $gt: 0 } } },
        { $group: { _id: LOG_DAY } },
      ]),
      this.days
        .find({ readerId: owner, 'marks.0': { $exists: true } }, { day: 1 })
        .lean(),
    ]);
    const found = new Set([
      ...logged.map((row) => row._id),
      ...marked.map((row) => row.day),
    ]);
    return [...found].sort();
  }

  /** 책마다 쪽수를 적은 날과 처음 적은 시각 */
  async pagesByBook(
    owner: Types.ObjectId,
    bookIds: Types.ObjectId[],
  ): Promise<Map<string, PagesDay[]>> {
    const rows = await this.logs
      .find(
        { readerId: owner, bookId: { $in: bookIds }, pages: { $gt: 0 } },
        { bookId: 1, day: 1, createdAt: 1 },
      )
      .lean<{ bookId: Types.ObjectId; day: Date; createdAt?: Date }[]>();
    const byBook = new Map<string, PagesDay[]>();
    for (const { bookId, day, createdAt } of rows) {
      const days = byBook.get(String(bookId)) ?? [];
      days.push({ day: dayOfLog(day), at: createdAt });
      byBook.set(String(bookId), days);
    }
    return byBook;
  }

  private async day(owner: Types.ObjectId, day: Day): Promise<ReadingDayView> {
    const [view] = await this.views(owner, day, day);
    return view;
  }

  /** `from`부터 `to`까지(둘 다 든다) 하루하루 — 쪽수와 읽은 날 표시를 합친다 */
  private async views(
    owner: Types.ObjectId,
    from: Day,
    to: Day,
  ): Promise<ReadingDayView[]> {
    const [rows, marked] = await Promise.all([
      /** 하루에 책 두 권을 읽었으면 두 줄이 같은 날에 있다 */
      this.logs.aggregate<{ _id: Day; pages: number }>([
        { $match: { readerId: owner, day: logWindow(from, to) } },
        { $group: { _id: LOG_DAY, pages: { $sum: '$pages' } } },
      ]),
      this.days.find({ readerId: owner, day: { $gte: from, $lte: to } }).lean(),
    ]);
    const pagesByDay = new Map(rows.map((row) => [row._id, row.pages]));
    const sourcesByDay = new Map(
      marked.map((row) => [row.day, row.marks.map((mark) => mark.source)]),
    );

    const out: ReadingDayView[] = [];
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const pages = pagesByDay.get(day) ?? 0;
      const found = new Set(sourcesByDay.get(day));
      /** 읽은 날 표시가 생기기 전의 기록은 쪽수만 있다 */
      if (pages > 0) found.add('pages');
      out.push({
        day,
        date: noonOf(day),
        pages,
        read: found.size > 0,
        sources: READING_SOURCES.filter((source) => found.has(source)),
      });
    }
    return out;
  }

  /**
   * 지금까지 읽은 쪽수를 책의 장르로 묶는다. 쪽수 기준인 이유는 책 한 권을
   * '장르 하나'로 셀 때보다, 두꺼운 책을 오래 읽은 만큼 그 장르가 그래프에서
   * 크게 보여야 하기 때문이다 — 300쪽 소설과 30쪽 만에 그만둔 에세이가 같은
   * 무게로 잡히면 실제로 무엇을 읽었는지 왜곡된다.
   *
   * 장르를 못 채운 책(카카오·Open Library로 들어왔거나 등록할 때 안 골랐던
   * 옛 책)은 '장르 없음'으로 따로 묶는다 — 조용히 지워 합계를 틀리게 하지 않는다.
   */
  async genreStats(readerId: string): Promise<GenreStat[]> {
    const owner = new Types.ObjectId(readerId);
    const rows = await this.logs.aggregate<{
      _id: Types.ObjectId;
      pages: number;
    }>([
      { $match: { readerId: owner } },
      { $group: { _id: '$bookId', pages: { $sum: '$pages' } } },
    ]);
    if (!rows.length) return [];

    const books = await this.books
      .find({ _id: { $in: rows.map((row) => row._id) } }, { genre: 1 })
      .lean();
    const genreByBook = new Map(
      books.map((book) => [String(book._id), book.genre]),
    );

    const pagesByGenre = new Map<string, number>();
    for (const row of rows) {
      const genre = genreByBook.get(String(row._id)) ?? '장르 없음';
      pagesByGenre.set(genre, (pagesByGenre.get(genre) ?? 0) + row.pages);
    }

    return [...pagesByGenre.entries()]
      .map(([genre, pages]) => ({ genre: genre as Genre | '장르 없음', pages }))
      .sort((a, b) => b.pages - a.pages);
  }

  /**
   * 쪽수가 이어진 날. 오늘부터 거슬러 세되, 오늘 아직 안 읽었으면 어제부터 센다 — 아침에 앱을
   * 열었다고 어제까지의 연속이 끊긴 것처럼 보이면 안 된다.
   */
  private async streak(readerId: Types.ObjectId, today: Day): Promise<number> {
    const read = await this.logs
      .find({
        readerId,
        day: logWindow(addDays(today, -LOOKBACK), today),
        pages: { $gt: 0 },
      })
      .distinct('day');

    const seen = new Set(read.map(dayOfLog));
    let cursor = seen.has(today) ? today : addDays(today, -1);
    let count = 0;

    while (seen.has(cursor)) {
      count += 1;
      cursor = addDays(cursor, -1);
    }

    return count;
  }
}

type LogRow = {
  _id: Types.ObjectId;
  day: Date;
  pages: number;
  createdAt?: Date;
};

function noonOf(day: Day): Date {
  return new Date(`${day}T12:00:00Z`);
}
