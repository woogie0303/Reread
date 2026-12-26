import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { ReaderMergeService } from '../auth/reader-merge.service';
import type { AuthedRequest } from '../common/jwt-auth.guard';
import { AccountDeletionService } from './account-deletion.service';
import { Departures } from './departures';
import { Reader } from './reader.schema';

/**
 * 요청을 처리하는 사이 독자가 사라졌으면, 그 요청이 적은 것이 주인 없이 남지 않게 한다. 가드는
 * 들어올 때만 독자를 보므로, 계정을 지우는 일이 먼저 끝나면 늦게 저장한 문장이 그대로 남는다.
 * 적는 길마다 따로 두지 않고 모든 쓰기 요청이 끝날 때 여기 한 곳에서 본다 — 도중에 실패한 요청도
 * 일부를 적었을 수 있어 함께 본다.
 *
 * - 계정이 지워졌으면 남은 것을 지운다.
 * - 익명 독자가 로그인한 계정에 합쳐졌으면 그 계정으로 옮긴다. 독자의 글이라 지우지 않는다.
 * - DB가 답하지 않거나 어느 쪽인지 모르면 아무것도 하지 않는다.
 *
 * 요청의 답은 바꾸지 않고, 여기서 난 오류로 요청이 실패하지도 않는다.
 */
@Injectable()
export class LateWritesInterceptor implements NestInterceptor {
  private readonly log = new Logger(LateWritesInterceptor.name);

  constructor(
    @InjectModel(Reader.name) private readonly readers: Model<Reader>,
    private readonly departures: Departures,
    private readonly deletion: AccountDeletionService,
    private readonly merge: ReaderMergeService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    /** `hadAccount`는 독자가 있는 것을 확인한 가드만 적는다 — 로그인하는 길은 보지 않는다 */
    if (request.method === 'GET' || request.hadAccount === undefined) {
      return next.handle();
    }
    return from(this.run(request, next));
  }

  private async run(
    { readerId = '', hadAccount = false }: AuthedRequest,
    next: CallHandler,
  ): Promise<unknown> {
    try {
      return await lastValueFrom(next.handle(), { defaultValue: undefined });
    } finally {
      try {
        await this.settle(readerId, hadAccount);
      } catch (error) {
        /** 오류의 글에는 값이 섞일 수 있어 이름만 적는다 */
        this.log.error(
          `독자가 아직 있는지 보지 못했어요: ${error instanceof Error ? error.name : '?'}`,
        );
      }
    }
  }

  private async settle(readerId: string, hadAccount: boolean): Promise<void> {
    /** 늦게 따라오는 복제본이 '없다'고 하면 안 된다 */
    if (await this.readers.exists({ _id: readerId }).read('primary')) return;

    const gone = this.departures.of(readerId);
    if (gone?.into) {
      await this.merge.moveLeftovers(readerId, gone.into);
    } else if (gone || hadAccount) {
      /** 소셜 계정이 붙은 독자는 합쳐지지 않는다 — 없으면 지워진 것이다 */
      await this.deletion.sweepLeftovers(readerId);
    } else {
      this.log.warn('사라진 익명 독자의 것이 남았을 수 있어요');
    }
  }
}
