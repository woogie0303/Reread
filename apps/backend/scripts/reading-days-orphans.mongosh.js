/**
 * 주인 없는 읽은 날(reading_days)을 정리한다. 옛 서버(1단계 전)는 reading_days를 모른다.
 * 새 서버에서 옛 서버로 되돌린 동안 계정을 지우거나 익명 독자가 로그인하면 줄이 남는다.
 *
 *   MODE=check (기본) 몇 줄인지만 센다
 *   MODE=apply 로그인하며 계정이 바뀐 독자의 줄은 그 계정으로 옮기고, 나머지는 지운다
 *
 *   MODE=check mongosh "<몽고 주소>" scripts/reading-days-orphans.mongosh.js
 *
 * **지운 줄은 되살릴 수 없다.** 옛 서버가 완전히 꺼진 뒤, 백업하고 돌린다. 옮길 계정은 쪽수
 * 표시에 적힌 책의 지금 주인으로 찾는다. 쪽수 표시가 하나도 없는 익명 독자의 줄은 어느
 * 계정으로 갔는지 알 수 없어서 지운 계정과 똑같이 지운다.
 */
const MODE = process.env.MODE ?? 'check';
if (!['check', 'apply'].includes(MODE)) {
  throw new Error(`MODE를 모릅니다: ${MODE}`);
}
print(`DB: ${db.getName()}  MODE: ${MODE}`);
/** 독자가 하나도 없으면 DB를 잘못 고른 것이다 — 모든 줄이 주인 없는 줄로 보인다 */
if (!db.readers.findOne()) throw new Error('readers가 비어 있어 멈춥니다.');

const orphans = db.reading_days
  .aggregate([
    { $group: { _id: '$readerId', rows: { $sum: 1 } } },
    {
      $lookup: {
        from: 'readers',
        localField: '_id',
        foreignField: '_id',
        as: 'reader',
      },
    },
    { $match: { reader: { $size: 0 } } },
  ])
  .toArray();

let moved = 0;
let deleted = 0;
orphans.forEach(({ _id: from, rows }) => {
  const bookIds = db.reading_days.distinct('marks.bookId', { readerId: from });
  const owners = db.books
    .distinct('readerId', { _id: { $in: bookIds } })
    .filter((id) => db.readers.countDocuments({ _id: id }) > 0);

  if (owners.length !== 1) {
    deleted += rows;
    if (MODE === 'apply') db.reading_days.deleteMany({ readerId: from });
    return;
  }

  moved += rows;
  if (MODE !== 'apply') return;
  const into = owners[0];
  db.reading_days
    .find({ readerId: from })
    .toArray()
    .forEach(({ _id, day, marks }) => {
      const now = new Date();
      db.reading_days.updateOne(
        { readerId: into, day },
        { $setOnInsert: { marks: [], createdAt: now, updatedAt: now } },
        { upsert: true },
      );
      marks.forEach((mark) => {
        const same = mark.bookId
          ? { source: mark.source, bookId: mark.bookId }
          : { source: mark.source };
        db.reading_days.updateOne(
          { readerId: into, day, marks: { $not: { $elemMatch: same } } },
          { $push: { marks: mark } },
        );
      });
      db.reading_days.deleteOne({ _id });
    });
});

print(`계정을 옮긴 독자의 줄: ${moved}`);
print(`주인을 알 수 없는 줄: ${deleted}`);
print(MODE === 'apply' ? '정리했습니다.' : '아무것도 바꾸지 않았습니다.');
