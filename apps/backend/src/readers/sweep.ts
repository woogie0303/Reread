import type { Logger } from '@nestjs/common';
import type { Types } from 'mongoose';

type Owned = {
  deleteMany(filter: { readerId: Types.ObjectId }): PromiseLike<unknown>;
};

/**
 * 이미 없는 독자의 것을 한 번 더 지운다. 지우거나 합치는 사이에 온 요청이 새로 적은 것이
 * 주인 없이 남지 않게 한다.
 *
 * **실패해도 던지지 않는다** — 독자가 없어서 다시 시도할 길이 없다. 하나가 실패해도 나머지는
 * 지우고, 어느 컬렉션인지만 남긴다. 누구의 것인지는 적지 않아도, `readerId`가 `readers`에
 * 없는 문서를 찾으면 된다.
 */
export async function sweep(
  owned: Record<string, Owned>,
  readerId: Types.ObjectId,
  log: Logger,
): Promise<void> {
  const failed: string[] = [];
  await Promise.all(
    Object.entries(owned).map(async ([name, model]) => {
      try {
        await model.deleteMany({ readerId });
      } catch (error) {
        /** 오류의 글에는 값이 섞일 수 있어 이름만 적는다 */
        failed.push(`${name}(${error instanceof Error ? error.name : '?'})`);
      }
    }),
  );
  if (failed.length) {
    log.error(`없는 독자의 것이 남았을 수 있어요: ${failed.sort().join(', ')}`);
  }
}
