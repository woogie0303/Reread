import type { Types } from 'mongoose';

/** 답을 못 받고 다시 보낸 요청은 이 안에 온다. 더 지난 뒤에 또 적은 줄은 새 기록이다. */
export const SAME_WITHIN_MS = 24 * 60 * 60_000;

/**
 * 방금 담은 것과 같은 문장을 찾는 조건 — 같은 독자, 책, 쪽, 글. 서버는 담았는데 답이 오는 길에
 * 끊기면 독자는 같은 요청을 다시 보내고, 그대로 받으면 같은 줄이 둘이 된다. 앱이 요청에 번호를
 * 붙이지 않아도(1.0.2) 막히도록 내용으로 가린다.
 *
 * 쪽수 없는 문장끼리는 같고, 쪽수가 있는 것과 없는 것은 다르다(null은 쪽수 없는 문장만 찾는다).
 */
export function sameSentence(
  readerId: Types.ObjectId,
  bookId: Types.ObjectId,
  { text, page }: { text: string; page?: number },
  now = new Date(),
) {
  return {
    readerId,
    bookId,
    text: text.trim(),
    page: page ?? null,
    createdAt: { $gte: new Date(now.getTime() - SAME_WITHIN_MS) },
  };
}
