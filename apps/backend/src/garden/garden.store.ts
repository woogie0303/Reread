import type { Model, Types } from 'mongoose';
import { moveIn } from './garden.plan';
import type { GardenRules, Spot } from './garden.rules';
import type { Garden, GardenItem } from './garden.schema';

/** 그 사이 다른 요청이 먼저 고쳤을 때 다시 해 보는 횟수 */
export const GARDEN_TRIES = 20;

const DUPLICATE = 11000;

/**
 * 읽은 뒤로 마당이 바뀌지 않았을 때만 물건을 더한다. 바뀌었으면 false — 다시 읽고 처음부터
 * 정해야 한다. `rev`가 0이면 아직 마당이 없는 독자다.
 */
export async function addItems(
  gardens: Model<Garden>,
  readerId: Types.ObjectId,
  rev: number,
  items: GardenItem[],
): Promise<boolean> {
  if (rev === 0) return begin(gardens, { readerId, items });
  const { matchedCount } = await gardens.updateOne(
    { readerId, rev },
    { $push: { items: { $each: items } }, $inc: { rev: 1 } },
  );
  return matchedCount > 0;
}

/** 첫 마당을 만든다. 그 사이 이미 생겼으면 false. */
async function begin(
  gardens: Model<Garden>,
  garden: Omit<Garden, 'rev'>,
): Promise<boolean> {
  try {
    await gardens.create({ ...garden, rev: 1 });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE) return false;
    throw error;
  }
}

/** 책장을 옮긴다. `addItems`와 같다 — 물건과 책장이 같은 `rev`를 써서 서로 겹치지 않는다. */
export async function moveShelf(
  gardens: Model<Garden>,
  readerId: Types.ObjectId,
  rev: number,
  { x, z, turn }: Spot,
): Promise<boolean> {
  const shelf = { x, z, turn };
  if (rev === 0) return begin(gardens, { readerId, items: [], shelf });
  const { matchedCount } = await gardens.updateOne(
    { readerId, rev },
    { $set: { shelf }, $inc: { rev: 1 } },
  );
  return matchedCount > 0;
}

/** 옮기거나 돌린다. `addItems`처럼 읽은 뒤로 바뀌지 않았을 때만 쓴다. */
export async function moveItem(
  gardens: Model<Garden>,
  readerId: Types.ObjectId,
  rev: number,
  id: string,
  { x, z, turn }: Spot,
): Promise<boolean> {
  const { matchedCount } = await gardens.updateOne(
    { readerId, rev, 'items.id': id },
    {
      $set: { 'items.$.x': x, 'items.$.z': z, 'items.$.turn': turn },
      $inc: { rev: 1 },
    },
  );
  return matchedCount > 0;
}

/** 지우는 책으로 놓은 집에서 그 책을 지운다. 집은 남는다. */
export async function forgetBookInGarden(
  gardens: Model<Garden>,
  readerId: Types.ObjectId,
  bookId: Types.ObjectId,
): Promise<void> {
  await gardens.updateOne(
    { readerId, 'items.book.bookId': bookId },
    { $unset: { 'items.$[house].book': 1 }, $inc: { rev: 1 } },
    { arrayFilters: [{ 'house.book.bookId': bookId }] },
  );
}

/**
 * 익명 독자의 마당을 계정에 합친다. 책장은 계정의 자리에 둔다. 물건을 먼저 옮기고 익명의 마당을 지워서, 도중에 끊겨도
 * 다시 하면 이어진다. 옮기는 사이 익명 쪽에 하나 더 놓였으면 그것까지 옮긴다.
 */
export async function mergeGardens(
  gardens: Model<Garden>,
  rules: GardenRules,
  from: Types.ObjectId,
  into: Types.ObjectId,
): Promise<void> {
  for (let tries = 0; tries < GARDEN_TRIES; tries += 1) {
    const theirs = await gardens.findOne({ readerId: from }).lean();
    if (!theirs) return;
    const mine = await gardens.findOne({ readerId: into }).lean();
    if (mine) {
      const shelf = mine.shelf ?? rules.shelf;
      const fresh = moveIn(rules, { items: mine.items, shelf }, theirs.items);
      if (fresh.length && !(await addItems(gardens, into, mine.rev, fresh))) {
        continue;
      }
    } else {
      /** 마당이 없던 계정은 책장까지 그대로 받는다 */
      const { items, shelf } = theirs;
      const same = { readerId: into, items, ...(shelf && { shelf }) };
      if (!(await begin(gardens, same))) continue;
    }
    const { deletedCount } = await gardens.deleteOne({
      _id: theirs._id,
      rev: theirs.rev,
    });
    if (deletedCount) return;
  }
  throw new Error('마당을 합치지 못했어요');
}
