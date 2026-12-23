/**
 * 아직 살아 있는 익명 독자의 리프레시 토큰을 1년으로 늘린다. 예전에 30일로 받은 것이라, 그
 * 안에 앱을 열지 않으면 기록에 닿을 길이 없어진다. 앱을 열면 저절로 1년이 되므로 한 번만 돌린다.
 *
 *   MODE=check (기본) 몇 개인지만 센다
 *   MODE=apply 만료일을 '토큰을 받은 날 + DAYS일'로 미룬다. 앞당기는 일은 없다
 *
 *   MODE=check mongosh "<몽고 주소>" scripts/anonymous-tokens.mongosh.js
 *
 * 옛 서버가 완전히 꺼진 뒤, 백업하고 돌린다. 옛 서버는 재발급할 때마다 다시 30일로 준다.
 * DAYS(기본 365)는 서버의 ANON_REFRESH_TOKEN_TTL_DAYS와 같게 준다. 만료됐거나 폐기된 토큰,
 * 로그인한 독자의 토큰은 건드리지 않는다. 두 번 돌려도 결과가 같다.
 */
const MODE = process.env.MODE ?? 'check';
if (!['check', 'apply'].includes(MODE)) {
  throw new Error(`MODE를 모릅니다: ${MODE}`);
}
const DAYS = Number(process.env.DAYS ?? 365);
if (!Number.isInteger(DAYS) || DAYS < 1) {
  throw new Error(`DAYS가 날수가 아닙니다: ${process.env.DAYS}`);
}
print(`DB: ${db.getName()}  MODE: ${MODE}  DAYS: ${DAYS}`);
if (!db.readers.findOne()) throw new Error('readers가 비어 있어 멈춥니다.');

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date();
const live = { revokedAt: { $exists: false }, expiresAt: { $gt: now } };
const extended = { $add: ['$createdAt', DAYS * DAY_MS] };

const targets = db.refresh_tokens
  .aggregate([
    { $match: { ...live, $expr: { $lt: ['$expiresAt', extended] } } },
    {
      $lookup: {
        from: 'readers',
        localField: 'readerId',
        foreignField: '_id',
        as: 'reader',
      },
    },
    {
      $match: {
        'reader.0': { $exists: true },
        'reader.0.accounts.0': { $exists: false },
      },
    },
    { $project: { readerId: 1, expiresAt: 1 } },
  ])
  .toArray();

const readersOf = (tokens) =>
  new Set(tokens.map(({ readerId }) => String(readerId))).size;
const soon = targets.filter(
  ({ expiresAt }) => expiresAt.getTime() < now.getTime() + 7 * DAY_MS,
);

/** 되살릴 수 없는 사람 — 서버에는 토큰의 해시만 있어서 새로 줄 길이 없다 */
const [lost] = db.readers
  .aggregate([
    { $match: { 'accounts.0': { $exists: false } } },
    {
      $lookup: {
        from: 'refresh_tokens',
        localField: '_id',
        foreignField: 'readerId',
        pipeline: [{ $match: live }, { $limit: 1 }],
        as: 'tokens',
      },
    },
    { $match: { tokens: { $size: 0 } } },
    {
      $lookup: {
        from: 'books',
        localField: '_id',
        foreignField: 'readerId',
        pipeline: [{ $limit: 1 }],
        as: 'books',
      },
    },
    {
      $group: {
        _id: null,
        readers: { $sum: 1 },
        withBooks: { $sum: { $size: '$books' } },
      },
    },
  ])
  .toArray();

print(`늘릴 토큰: ${targets.length}개 (익명 독자 ${readersOf(targets)}명)`);
print(`그중 7일 안에 만료: ${soon.length}개 (${readersOf(soon)}명)`);
print(
  `이미 쓸 수 있는 토큰이 없는 익명 독자: ${lost?.readers ?? 0}명 (책이 있는 독자 ${lost?.withBooks ?? 0}명)`,
);

if (MODE === 'apply') {
  let changed = 0;
  for (let i = 0; i < targets.length; i += 1000) {
    /** 세는 사이 로그아웃했거나 재발급한 것은 건너뛴다 */
    changed += db.refresh_tokens.updateMany(
      {
        _id: { $in: targets.slice(i, i + 1000).map(({ _id }) => _id) },
        ...live,
      },
      [{ $set: { expiresAt: { $max: ['$expiresAt', extended] } } }],
    ).modifiedCount;
  }
  print(`늘렸습니다: ${changed}개`);
} else {
  print('아무것도 바꾸지 않았습니다.');
}
