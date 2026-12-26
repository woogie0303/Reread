import { Injectable } from '@nestjs/common';

/** 가장 오래 걸리는 요청(모델에게 묻기)보다 넉넉히 길게 */
const KEEP_MS = 15 * 60_000;

/**
 * 방금 사라진 독자가 지워진 것인지, 다른 계정에 합쳐진 것인지. 독자 문서만 봐서는 둘 다 '없음'이라
 * 가릴 수 없는데, 하나는 남은 것을 지워야 하고 하나는 옮겨야 한다.
 *
 * 저장하지 않고 이 서버의 기억에만 잠깐 둔다. 다른 서버에서 사라졌거나(배포할 때 옛 서버와 새 서버가
 * 겹치는 동안) 서버가 다시 떴으면 모른다 — 모르면 지우지 않는다.
 */
@Injectable()
export class Departures {
  private readonly gone = new Map<string, { at: number; into?: string }>();

  /** 독자를 지우기 **전에** 적는다 — 사라진 것을 본 쪽이 까닭도 볼 수 있게 */
  deleted(readerId: string): void {
    this.note(readerId);
  }

  merged(readerId: string, into: string): void {
    this.note(readerId, into);
  }

  of(readerId: string): { into?: string } | undefined {
    return this.gone.get(readerId);
  }

  private note(readerId: string, into?: string): void {
    const now = Date.now();
    for (const [id, { at }] of this.gone) {
      if (now - at > KEEP_MS) this.gone.delete(id);
    }
    this.gone.set(readerId, { at: now, into });
  }
}
