import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Book } from '../books/book.schema';
import { DEFAULT_TIME_ZONE, dayIn, type Day } from '../common/time-zone';
import { gardenOn } from '../features/features.controller';
import { ReadingService } from '../reading/reading.service';
import type { PlaceItemDto, SpotDto } from './dto/garden.dto';
import {
  canMove,
  canMoveShelf,
  HOUSE,
  placedToday,
  plan,
  readsWithPages,
  sizeOf,
  unspentDays,
  type Refusal,
} from './garden.plan';
import {
  GARDEN_RULES,
  type GardenRules,
  type ShopItem,
  type Spot,
} from './garden.rules';
import { Garden, type FinishedRead, type GardenItem } from './garden.schema';
import {
  addItems,
  forgetBookInGarden,
  GARDEN_TRIES,
  moveItem,
  moveShelf,
} from './garden.store';

type HouseView = { bookId: string; read: number };

export type GardenView = {
  today: Day;
  /** 남은 씨앗 */
  seeds: number;
  /** 지금까지 읽은 날 — 물건이 열리는 기준 */
  readDays: number;
  /** 마지막으로 읽은 날. 읽은 날이 없으면 null. 저장하지 않고 읽은 날에서 고른다. */
  lastReadOn: Day | null;
  /** 오늘 놓을 수 있는 것을 다 놓았는지 */
  placedToday: boolean;
  /** 땅의 한 변. x와 z는 0부터 `size - 1`까지다. */
  size: number;
  /** 두 칸을 차지한다. 짝수 방향이면 (x, z)와 (x + 1, z), 홀수면 (x, z)와 (x, z + 1). */
  shelf: Spot;
  items: (Spot & {
    id: string;
    kind: string;
    placedOn: Day;
    /** 집에만 있고, 그 책을 지웠으면 없다 */
    book?: HouseView;
  })[];
  shop: (ShopItem & { unlocked: boolean })[];
  /** 다 읽었는데 아직 놓지 않은 집 */
  houses: (HouseView & { price: number })[];
};

type Reason = Refusal | 'busy' | 'off';

const REFUSALS: Record<Reason, string> = {
  'placed-today': '오늘은 이미 놓았어요.',
  'no-seed': '씨앗이 모자라요.',
  locked: '아직 열리지 않은 물건이에요.',
  taken: '여기에는 놓을 수 없어요.',
  'price-changed': '값이 바뀌었어요. 다시 확인해 주세요.',
  'no-house': '이 책의 집은 놓을 수 없어요.',
  busy: '지금은 바꾸지 못했어요. 다시 시도해 주세요.',
  off: '지금은 마당을 바꿀 수 없어요.',
};

@Injectable()
export class GardenService {
  constructor(
    @InjectModel(Garden.name) private readonly gardens: Model<Garden>,
    @InjectModel(Book.name) private readonly books: Model<Book>,
    @Inject(GARDEN_RULES) private readonly rules: GardenRules,
    private readonly reading: ReadingService,
    private readonly config: ConfigService,
  ) {}

  /** 보기만 해서는 아무것도 적지 않는다 */
  async view(
    readerId: string,
    zone: string,
    now = new Date(),
  ): Promise<GardenView> {
    const owner = new Types.ObjectId(readerId);
    const { items, shelf } = await this.load(owner);
    const [readDays, houses] = await Promise.all([
      this.reading.readDays(readerId),
      this.houses(owner, items, zone),
    ]);
    const today = dayIn(now, zone);

    return {
      today,
      seeds: unspentDays(this.rules, readDays, items).length,
      readDays: readDays.length,
      lastReadOn: readDays.at(-1) ?? null,
      placedToday: placedToday(this.rules, items, today),
      size: sizeOf(this.rules, { items, shelf }),
      shelf: { x: shelf.x, z: shelf.z, turn: shelf.turn },
      items: items.map(({ id, kind, x, z, turn, placedOn, book }) => ({
        id,
        kind,
        x,
        z,
        turn,
        placedOn,
        ...(book && { book: { bookId: String(book.bookId), read: book.read } }),
      })),
      shop: this.rules.shop.map((item) => ({
        ...item,
        unlocked: readDays.length >= item.unlockAt,
      })),
      houses: houses.map(({ bookId, read }) => ({
        bookId: String(bookId),
        read,
        price: this.rules.house.price,
      })),
    };
  }

  /**
   * 물건 하나를 놓는다. 같은 `id`는 몇 번을 보내도 하나다. 동시에 온 요청은 먼저 쓴 것이
   * 이기고, 진 쪽은 바뀐 마당을 다시 읽고 처음부터 정한다.
   */
  async place(
    readerId: string,
    dto: PlaceItemDto,
    zone: string,
    now = new Date(),
  ): Promise<GardenView> {
    if (!gardenOn(this.config)) {
      throw await this.refusal('off', readerId, zone);
    }
    const owner = new Types.ObjectId(readerId);
    const { book, ...rest } = dto;
    if ((dto.kind === HOUSE) !== !!book) {
      throw new BadRequestException('집은 다 읽은 책을 골라 놓아요.');
    }
    if (!book && !this.rules.shop.some(({ kind }) => kind === dto.kind)) {
      throw new BadRequestException('상점에 없는 물건이에요.');
    }
    const wish = {
      ...rest,
      ...(book && {
        book: { bookId: new Types.ObjectId(book.bookId), read: book.read },
      }),
    };

    for (let tries = 0; tries < GARDEN_TRIES; tries += 1) {
      const { rev, items, shelf } = await this.load(owner);
      if (items.some(({ id }) => id === dto.id)) {
        return this.view(readerId, zone, now);
      }
      const [readDays, houses] = await Promise.all([
        this.reading.readDays(readerId),
        book ? this.houses(owner, items, zone) : [],
      ]);
      const today = dayIn(now, zone);
      const item = plan(
        this.rules,
        { items, shelf, readDays, houses, today },
        wish,
      );
      if (typeof item === 'string')
        throw await this.refusal(item, readerId, zone, now);
      if (await addItems(this.gardens, owner, rev, [item])) {
        if (item.book) await this.forgetIfGone(owner, item.book.bookId);
        return this.view(readerId, zone, now);
      }
    }
    throw await this.refusal('busy', readerId, zone, now);
  }

  /** 옮기거나 돌린다. 씨앗이 들지 않고 '하루에 하나'에도 세지 않는다. */
  async move(
    readerId: string,
    id: string,
    { x, z, turn }: SpotDto,
    zone: string,
  ): Promise<GardenView> {
    if (!gardenOn(this.config)) {
      throw await this.refusal('off', readerId, zone);
    }
    const owner = new Types.ObjectId(readerId);
    for (let tries = 0; tries < GARDEN_TRIES; tries += 1) {
      const { rev, items, shelf } = await this.load(owner);
      if (!items.some((item) => item.id === id)) {
        throw new NotFoundException('물건을 찾지 못했어요.');
      }
      if (!canMove(this.rules, { items, shelf }, id, { x, z }))
        throw await this.refusal('taken', readerId, zone);
      if (await moveItem(this.gardens, owner, rev, id, { x, z, turn })) {
        return this.view(readerId, zone);
      }
    }
    throw await this.refusal('busy', readerId, zone);
  }

  /** 책장을 옮기거나 돌린다. 처음 자리 그대로면 저장하지 않는다. */
  async moveShelf(
    readerId: string,
    { x, z, turn }: SpotDto,
    zone: string,
  ): Promise<GardenView> {
    if (!gardenOn(this.config)) {
      throw await this.refusal('off', readerId, zone);
    }
    const owner = new Types.ObjectId(readerId);
    for (let tries = 0; tries < GARDEN_TRIES; tries += 1) {
      const { rev, items, shelf } = await this.load(owner);
      if (shelf.x === x && shelf.z === z && shelf.turn === turn) {
        return this.view(readerId, zone);
      }
      if (!canMoveShelf(this.rules, { items, shelf }, { x, z, turn })) {
        throw await this.refusal('taken', readerId, zone);
      }
      if (await moveShelf(this.gardens, owner, rev, { x, z, turn })) {
        return this.view(readerId, zone);
      }
    }
    throw await this.refusal('busy', readerId, zone);
  }

  /**
   * 못 하는 까닭과 지금 마당. 앱은 먼저 옮겨 보이고, 거절되면 이 마당으로 되돌린다. 까닭은
   * 글이 아니라 `reason`으로 가린다.
   */
  private async refusal(
    reason: Reason,
    readerId: string,
    zone: string,
    now?: Date,
  ): Promise<ConflictException> {
    const garden = await this.view(readerId, zone, now);
    return new ConflictException({
      statusCode: 409,
      message: REFUSALS[reason],
      reason,
      garden,
    });
  }

  private async load(
    owner: Types.ObjectId,
  ): Promise<{ rev: number; items: GardenItem[]; shelf: Spot }> {
    const garden = await this.gardens.findOne({ readerId: owner }).lean();
    const { rev, items, shelf } = garden ?? { rev: 0, items: [] };
    return { rev, items, shelf: shelf ?? this.rules.shelf };
  }

  /** 놓는 사이 책을 지웠으면 그 자취가 마당에만 남는다 — 남기지 않는다 */
  private async forgetIfGone(
    owner: Types.ObjectId,
    bookId: Types.ObjectId,
  ): Promise<void> {
    if (!(await this.books.exists({ _id: bookId }))) {
      await forgetBookInGarden(this.gardens, owner, bookId);
    }
  }

  /**
   * 아직 집을 놓지 않은 완독들, 다 읽은 차례대로. 쪽수를 적으며 읽은 것만 센다
   * (`readsWithPages`).
   */
  private async houses(
    owner: Types.ObjectId,
    items: readonly GardenItem[],
    zone: string,
  ): Promise<FinishedRead[]> {
    const books = await this.books
      .find(
        {
          readerId: owner,
          $or: [
            { finishedAt: { $ne: null } },
            { 'pastReads.0': { $exists: true } },
          ],
        },
        { finishedAt: 1, pastReads: 1 },
      )
      .lean();
    if (!books.length) return [];
    const pagesByBook = await this.reading.pagesByBook(
      owner,
      books.map(({ _id }) => _id),
    );
    const { seedsFrom } = this.rules;

    return books
      .flatMap(({ _id, finishedAt, pastReads = [] }) => {
        const ends = [
          ...pastReads.map((past) => past.finishedAt),
          ...(finishedAt ? [finishedAt] : []),
        ];
        const pages = pagesByBook.get(String(_id)) ?? [];
        const placed = items.flatMap(({ book }) =>
          book?.bookId.equals(_id) ? [book.read] : [],
        );
        return (
          readsWithPages(ends, pages, zone)
            .filter((read) => !placed.includes(read))
            /** 쪽수를 고쳐 가며 되풀이해도 집은 그 책을 읽은 날보다 많아지지 않는다 */
            .slice(0, Math.max(0, pages.length - placed.length))
            .map((read) => ({ bookId: _id, read, end: ends[read] }))
        );
      })
      .filter(
        /** 어디서 보든 같게, 정한 날도 한 시간대로 견준다 */
        ({ end }) => !seedsFrom || dayIn(end, DEFAULT_TIME_ZONE) >= seedsFrom,
      )
      .sort((a, b) => a.end.getTime() - b.end.getTime())
      .map(({ bookId, read }) => ({ bookId, read }));
  }
}
