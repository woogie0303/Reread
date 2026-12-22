import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { Reader } from '../readers/reader.schema';
import {
  RefreshToken,
  type RefreshTokenDocument,
} from './schemas/refresh-token.schema';

const DAY_MS = 24 * 60 * 60 * 1000;

const NOT_REVOKED = { revokedAt: { $exists: false } };

export type IssuedTokens = {
  accessToken: string;
  refreshToken: string;
  /** 액세스 토큰이 몇 초 뒤에 만료되는지 */
  expiresIn: number;
};

/**
 * 토큰 두 장을 만들고 돌리는 곳.
 *
 * 액세스는 짧게 살고 서명만으로 검사한다. 리프레시는 길게 살지만 DB에 해시로
 * 남겨 언제든 끊을 수 있게 한다 — 서명만으로 검사하는 긴 토큰은 로그아웃해도
 * 만료 전까지 살아 있고, 그건 로그아웃이라고 부를 수 없다.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectModel(RefreshToken.name)
    private readonly tokens: Model<RefreshToken>,
    @InjectModel(Reader.name) private readonly readers: Model<Reader>,
  ) {}

  async issue(readerId: string): Promise<IssuedTokens> {
    return this.create(
      new Types.ObjectId(readerId),
      await this.expiryFor(readerId),
    );
  }

  /**
   * 새 토큰을 내주되 **쓴 토큰은 새 토큰이 처음 쓰일 때까지 살려 둔다.** 답이 가다가 끊기면
   * 앱에는 쓴 토큰뿐인데, 익명 독자는 그것이 자기 기록에 닿는 유일한 길이다. 앱이 새 토큰을
   * 들고 오면 받았다는 뜻이라 그때 앞의 토큰을 폐기한다(`confirm`).
   *
   * 폐기된 토큰이 다시 오면 누군가 훔쳐 쓰고 있다는 뜻이라, 그 독자의 세션을 전부 끊는다.
   */
  async rotate(refreshToken: string): Promise<IssuedTokens> {
    const found = await this.tokens.findOne({ tokenHash: hash(refreshToken) });

    if (!found || found.expiresAt.getTime() < Date.now()) throw signInAgain();

    if (found.revokedAt || !(await this.confirm(found))) {
      await this.revokeAll(found.readerId);
      throw signInAgain();
    }

    const expiresAt = await this.expiryFor(found.readerId.toString());

    /**
     * 쓴 토큰의 기한을 새 토큰만큼 미룬다. 새 토큰을 받아 줄지는 앞의 토큰을 보고 정하는데,
     * 앞의 것이 먼저 만료돼 지워지면 볼 것이 없다. 그 사이 로그아웃했으면 여기서 멈춘다.
     */
    const kept = await this.tokens.updateOne(
      { _id: found._id, ...NOT_REVOKED },
      { $max: { expiresAt }, $unset: { issuedFrom: 1 } },
    );
    if (kept.matchedCount === 0) throw signInAgain();

    return this.create(found.readerId, expiresAt, found._id);
  }

  /** 아직 폐기하지 않은 앞의 토큰도 함께 끊는다 — 남겨 두면 로그아웃한 뒤에도 통한다 */
  async revoke(refreshToken: string): Promise<void> {
    const found = await this.tokens.findOne({ tokenHash: hash(refreshToken) });
    if (!found) return;

    await this.tokens.updateMany(
      {
        _id: { $in: [found._id, found.issuedFrom].filter(Boolean) },
        ...NOT_REVOKED,
      },
      { $set: { revokedAt: new Date() } },
    );
  }

  /**
   * 앱이 새 토큰을 받았다는 것이 확인됐으니 앞의 토큰을 폐기한다. 답이 여러 번 끊기면 한
   * 토큰에서 여럿이 나가는데, 그중 **먼저 쓰인 하나만** 이어진다. 둘째가 쓰이면 서로 다른
   * 두 곳이 들고 있는 것이다. 문서 하나를 한 번에 고쳐서 정하므로 서버가 여럿이어도 같다.
   *
   * 앞의 토큰이 없으면 계정이 지워졌거나 다른 계정에 합쳐진 것이다.
   */
  private async confirm(token: RefreshTokenDocument): Promise<boolean> {
    if (!token.issuedFrom) return true;

    const now = new Date();
    const { matchedCount } = await this.tokens.updateOne(
      {
        _id: token.issuedFrom,
        $or: [NOT_REVOKED, { confirmedBy: token._id }],
      },
      {
        $set: { revokedAt: now, confirmedBy: token._id },
        /** 폐기한 것은 도난을 알아볼 동안만 둔다 — 익명 독자의 것이 한 해치 쌓이지 않게 */
        $min: { expiresAt: new Date(now.getTime() + this.signedInTtlMs()) },
      },
    );
    return matchedCount > 0;
  }

  private async revokeAll(readerId: Types.ObjectId): Promise<void> {
    await this.tokens.updateMany(
      { readerId, ...NOT_REVOKED },
      { $set: { revokedAt: new Date() } },
    );
  }

  private async create(
    readerId: Types.ObjectId,
    expiresAt: Date,
    issuedFrom?: Types.ObjectId,
  ): Promise<IssuedTokens> {
    const accessToken = await this.jwt.signAsync({ sub: readerId.toString() });
    const refreshToken = randomBytes(48).toString('base64url');

    await this.tokens.create({
      readerId,
      tokenHash: hash(refreshToken),
      expiresAt,
      issuedFrom,
    });

    return { accessToken, refreshToken, expiresIn: this.accessTtlSeconds() };
  }

  /**
   * 익명 독자는 오래 쉬어도 돌아올 수 있게 길게 준다. 로그인한 독자는 다시 로그인하면
   * 되지만, 익명 독자는 토큰이 만료되면 기록에 닿을 길이 없다.
   */
  private async expiryFor(readerId: string): Promise<Date> {
    const reader = await this.readers.findById(readerId, { accounts: 1 });
    if (!reader) throw signInAgain();

    const ttl =
      reader.accounts.length === 0
        ? this.anonymousTtlMs()
        : this.signedInTtlMs();
    return new Date(Date.now() + ttl);
  }

  private accessTtlSeconds(): number {
    return Number(this.config.get('ACCESS_TOKEN_TTL_SECONDS') ?? 60 * 15);
  }

  private signedInTtlMs(): number {
    return Number(this.config.get('REFRESH_TOKEN_TTL_DAYS') ?? 30) * DAY_MS;
  }

  private anonymousTtlMs(): number {
    const days = this.config.get<string>('ANON_REFRESH_TOKEN_TTL_DAYS') ?? 365;
    return Number(days) * DAY_MS;
  }
}

function signInAgain(): UnauthorizedException {
  return new UnauthorizedException('다시 로그인해 주세요.');
}

/** 원문은 남기지 않는다 — 대조에 필요한 건 해시뿐이다 */
function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
