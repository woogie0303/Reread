/**
 * 읽은 날 표시(reading_days)가 생기기 전의 쪽수 기록을 표시로 옮겨 적는다.
 *
 * **안 돌려도 앱은 맞게 돈다** — 서버가 쪽수 기록과 표시를 합쳐 읽는다. 읽은 날을
 * reading_days 하나로 세고 싶을 때(판단 기준 재기 등) 돌린다. reading_logs는 읽기만 한다.
 *
 *   MODE=check    (기본) 몇 줄을 옮길지만 센다
 *   MODE=apply    옮긴다. 몇 번을 돌려도 결과가 같다
 *   MODE=rollback 이 스크립트가 단 표시만 뗀다
 *
 *   MODE=check mongosh "<몽고 주소>" scripts/reading-days.mongosh.js
 *
 * apply 뒤에 독자가 책을 지웠다면 rollback은 그 책의 옛 읽은 날도 함께 뗀다(쪽수 기록이 이미
 * 없어 되살릴 것이 없다). 그래서 apply 전에 백업하고, 되돌릴 일이 있으면 바로 되돌린다.
 */
const MODE = process.env.MODE ?? 'check';
if (!['check', 'apply', 'rollback'].includes(MODE)) {
  throw new Error(`MODE를 모릅니다: ${MODE}`);
}
print(`DB: ${db.getName()}  MODE: ${MODE}`);

if (MODE === 'rollback') {
  const pulled = db.reading_days.updateMany(
    { 'marks.migratedAt': { $exists: true } },
    { $pull: { marks: { migratedAt: { $exists: true } } } },
  );
  print(`표시를 뗀 날: ${pulled.modifiedCount}`);
} else {
  /** 서버가 부팅할 때 만드는 것과 같은 인덱스 — 없으면 같은 날이 두 줄이 될 수 있다 */
  if (MODE === 'apply') {
    db.reading_days.createIndex({ readerId: 1, day: 1 }, { unique: true });
  }
  /**
   * 옛 서버가 어느 시간대로 하루를 잘랐는지. 0시면 UTC, 15시면 서울이다. 둘 다 날짜는 맞게
   * 읽는다. UTC였다면 서울 0시~9시에 읽은 것이 전날로 적혀 있고, 그건 되살리지 않는다
   * (docs/architecture/backend.md). 다른 시각이 있으면 약속이 깨진 것이라 옮기지 않는다.
   */
  const hours = db.reading_logs
    .aggregate([
      {
        $group: {
          _id: { $dateToString: { date: '$day', format: '%H:%M:%S.%L' } },
          rows: { $sum: 1 },
          from: { $min: '$createdAt' },
          to: { $max: '$createdAt' },
        },
      },
      {
        $project: {
          rows: 1,
          from: { $dateToString: { date: '$from', onNull: '모름' } },
          to: { $dateToString: { date: '$to', onNull: '모름' } },
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray();
  hours.forEach(({ _id, rows, from, to }) =>
    print(`day가 UTC ${_id}인 줄: ${rows} (만든 때 ${from} ~ ${to})`),
  );
  const known = ['00:00:00.000', '15:00:00.000'];
  if (hours.some(({ _id }) => !known.includes(_id))) {
    throw new Error('UTC 0시도 서울 0시도 아닌 day가 있어 멈춥니다.');
  }

  const migratedAt = new Date();
  let missing = 0;
  let total = 0;

  db.reading_logs
    .aggregate([
      { $match: { pages: { $gt: 0 } } },
      {
        $project: {
          readerId: 1,
          bookId: 1,
          recordedAt: { $ifNull: ['$createdAt', '$day'] },
          /** `dayOfLog`(reading-log.schema.ts)와 같은 약속 */
          label: {
            $dateToString: {
              date: '$day',
              format: '%Y-%m-%d',
              timezone: 'Asia/Seoul',
            },
          },
        },
      },
    ])
    .forEach(({ readerId, bookId, recordedAt, label }) => {
      total += 1;
      const mark = { source: 'pages', bookId };
      const marked = db.reading_days.countDocuments({
        readerId,
        day: label,
        marks: { $elemMatch: mark },
      });
      if (marked) return;
      missing += 1;
      if (MODE !== 'apply') return;

      const now = new Date();
      db.reading_days.updateOne(
        { readerId, day: label },
        { $setOnInsert: { marks: [], createdAt: now, updatedAt: now } },
        { upsert: true },
      );
      db.reading_days.updateOne(
        { readerId, day: label, marks: { $not: { $elemMatch: mark } } },
        { $push: { marks: { ...mark, recordedAt, migratedAt } } },
      );
    });

  print(`쪽수 기록 ${total}줄 중 표시가 없던 것 ${missing}줄`);
  print(MODE === 'apply' ? '옮겼습니다.' : '아무것도 바꾸지 않았습니다.');
}
