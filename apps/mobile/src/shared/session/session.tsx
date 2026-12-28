import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import {
  api,
  isUnreachable,
  onUnauthenticated,
  Unauthenticated,
} from '@/shared/api/client';
import {
  claimHomeWidget,
  clearHomeWidget,
} from '@/shared/home-widget/home-widget';
import { clearReminder } from '@/shared/notifications/reminder';
import { clearTokens, readTokens, saveTokens } from '@/shared/api/tokens';
import type {
  ProviderName,
  ReaderView,
  SignInResult,
} from '@/shared/api/types';
import { saidBy } from '@/shared/lib/spoken';
import { clearReaderDevice } from './device-keys';
import {
  clearLastProvider,
  readLastProvider,
  saveLastProvider,
} from './last-provider';
import {
  anonymousSignIn,
  reviewSignIn as doReviewSignIn,
  signInWith,
} from './oauth';

/** offline — 들어갈 사람은 있는데(또는 새로 들일 텐데) 서버에 닿지 못했다 */
type Status = 'loading' | 'in' | 'out' | 'offline';

/** 문 앞에서 이만큼만 기다린다 — 끝없이 기다리면 스플래시에 갇힌다 */
const OPEN_TIMEOUT = 10_000;
/** 끊긴 동안 스스로 다시 물어보는 간격 */
const RETRY_EVERY = 10_000;

type Session = {
  status: Status;
  reader: ReaderView | null;
  /** 들어오지 못한 이유 — 로그인 화면이 그대로 보여준다 */
  problem: string | null;
  /**
   * 이번 실행이 저장된 세션 없이 시작했다 — 처음 깐 기기거나 로그아웃한 뒤다. 첫 실행
   * 안내는 이때만 고른다. 이미 쓰던 독자가 업데이트했다고 안내를 내밀면 방해가 된다.
   */
  fresh: boolean;
  /** 서버에 닿지 못했을 때 처음부터 다시 들어가 본다 */
  retry: () => Promise<void>;
  signIn: (provider: ProviderName) => Promise<void>;
  reviewSignIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /**
   * 계정을 지우고(`remove`) 이 기기를 처음 깐 것처럼 되돌려 익명으로 새로 들어간다.
   * 서버에서 지워진 계정이라 로그아웃 요청은 보내지 않는다. 지우지 못하면 그대로 던진다.
   */
  forget: (remove: () => Promise<void>) => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

/**
 * 지금 쓰는 사람 하나. 화면은 이걸 통해서만 '지금 누구인지'를 안다.
 *
 * 앱을 열 때 저장된 토큰으로 한 번 물어본다. 토큰이 살아 있으면 그대로 들어가고, 죽었으면
 * 지운다 — 만료된 토큰을 들고 앱을 돌아다니다 화면마다 하나씩 실패하는 것보다 문 앞에서
 * 한 번 확인하는 게 낫다.
 *
 * **토큰이 없으면 로그인 없이 들인다**(익명 독자). 무엇을 하는 앱인지 써 보기도 전에
 * 로그인을 요구하면 거기서 돌아선다. 질문 몫이 작을 뿐 나머지는 같고, 나중에 로그인하면
 * 익명으로 쌓은 기록이 그 계정으로 옮겨진다(서버 `ReaderMergeService`). 다만 이 기기에서
 * 한 번이라도 로그인했으면 익명으로 들이지 않고 로그인 화면을 보인다
 * (`last-provider.ts`) — 원래 계정과 따로 노는 기록이 생기지 않게.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [reader, setReader] = useState<ReaderView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const queryClient = useQueryClient();

  const enter = useCallback(
    async (result: SignInResult) => {
      /** 다른 사람일 수 있다. 홈이 새로 받은 것으로 다시 적는다 */
      await clearHomeWidget();
      await saveTokens(result);
      /**
       * 캐시는 독자 하나만 안다는 전제로 쌓인다(쿼리 키에 독자 id가 없다).
       * 비우지 않으면 방금 로그아웃한 사람의 책·서랍이 새로 들어온 사람
       * 화면에 그대로 남는다 — 서버는 매번 옳게 답해도 화면이 그걸 무시하고
       * 캐시부터 보여주기 때문이다. 익명에서 로그인으로 넘어갈 때도 비운다 —
       * 합쳐진 기록을 서버에서 다시 받아야 한다.
       *
       * `clear`가 아니라 `resetQueries`다 — 문이 열리기 전에 이미 떠서 실패한 화면(홈)도
       * 새 토큰으로 다시 물어야 '불러오지 못했어요'에 멈춰 있지 않는다.
       */
      void queryClient.resetQueries();
      setReader(result.reader);
      setProblem(null);
      setStatus('in');
    },
    [queryClient],
  );

  const fail = useCallback((error: unknown) => {
    setProblem(saidBy(error));
    setStatus(isUnreachable(error) ? 'offline' : 'out');
  }, []);

  /**
   * 들어갈 길을 고른다. 저장된 토큰이 있으면 그걸로 먼저 들어가고, 죽었으면 지운다.
   * 서버에 닿지 못한 것뿐이면 토큰을 지키고 새 독자도 만들지 않는다. `anonymous`일 때만 익명으로 들어간다.
   * `ended`는 쓰는 중에 토큰이 죽어 다시 들어가는 때다.
   */
  const open = useCallback(
    async (anonymous: boolean, ended = false) => {
      const stored = await readTokens();
      if (stored) {
        try {
          const known = await api<ReaderView>('/auth/me', {
            timeoutMs: OPEN_TIMEOUT,
          });
          void claimHomeWidget(known.id);
          setReader(known);
          setProblem(null);
          /** 끊긴 동안 실패한 화면들이 다시 묻게 한다 */
          void queryClient.resetQueries({
            predicate: (query) => query.state.status === 'error',
          });
          setStatus('in');
          return;
        } catch (error) {
          /** 토큰이 죽었다는 답이 아니면 지우지 않는다 */
          if (!(error instanceof Unauthenticated)) {
            fail(error);
            return;
          }
          /** 토큰이 죽었거나 서버가 모르는 독자다 — 지우고 새로 들어온다 */
          await clearTokens();
        }
      }
      /**
       * 여기까지 왔으면 이 기기에 이어 쓸 독자가 없다 — 토큰이 죽었거나, 나가는 도중에 앱이
       * 꺼졌다. 앞사람이 이 기기와 위젯에 남긴 것을 지운다. 서버에 닿지 못한 때는 오지 않는다.
       */
      await clearReaderDevice();

      if (!anonymous) {
        if (ended) {
          /** 왜 로그인 화면이 섰는지 말하고, 앞사람의 기록을 남기지 않는다 */
          setProblem(new Unauthenticated().message);
          queryClient.clear();
          setReader(null);
        }
        setStatus('out');
        return;
      }
      try {
        await enter(await anonymousSignIn());
      } catch (error) {
        fail(error);
      }
    },
    [enter, fail, queryClient],
  );

  /** 지금 로그인해 쓰는 사람인지 */
  const member = useRef(false);
  const opening = useRef<Promise<void> | null>(null);
  /**
   * 앱을 열 때와 다시 시도할 때 같은 길로 들어간다. 한 번에 하나만 돈다 — 버튼과 자동
   * 재시도가 겹치면 익명 독자가 둘 생길 수 있다.
   */
  const start = useCallback(
    (ended = false) => {
      opening.current ??= (async () => {
        try {
          /**
           * 상태가 'loading'을 벗어나기 전에 정한다 — 문(`Gate`)이 그 순간 안내를 띄울지
           * 고르는데, 그때 이 값이 아직 없으면 처음 온 기기에서 안내를 건너뛴다.
           */
          const [stored, last] = await Promise.all([
            readTokens(),
            readLastProvider(),
          ]);
          setFresh(!stored);
          /**
           * 이 기기에서 로그인한 적이 있으면 익명으로 들이지 않고 로그인 화면을 보인다.
           * 방금까지 로그인해 쓰던 사람도 같다 — '최근 로그인'이 적히지 않은 계정도 있다.
           */
          await open(!last && !(ended && member.current), ended);
        } catch (error) {
          fail(error);
        }
      })().finally(() => {
        opening.current = null;
      });
      return opening.current;
    },
    [open, fail],
  );

  useEffect(() => {
    void start();
  }, [start]);

  /** 들어와 있을 때만 듣는다 — 스스로 나가는 중에 받은 401로 다시 들어가면 안 된다 */
  const inside = useRef(false);
  useEffect(() => {
    inside.current = status === 'in';
    member.current = Boolean(reader && !reader.anonymous);
  }, [status, reader]);

  /** 쓰는 중에 토큰이 죽으면 앱을 껐다 켠 것과 같은 길로 다시 들어간다 */
  useEffect(
    () =>
      onUnauthenticated(() => {
        if (inside.current) void start(true);
      }),
    [start],
  );

  /**
   * 서버가 돌아오면 앱을 껐다 켜지 않아도 이어지게 한다. 저장된 독자가 있을 때만 저절로
   * 다시 묻는다 — 처음 온 기기가 되풀이하면 답을 못 받은 요청마다 익명 독자가 생긴다.
   */
  useEffect(() => {
    if (status !== 'offline' || fresh) return;
    const timer = setInterval(() => void start(), RETRY_EVERY);
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') void start();
    });
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, [status, fresh, start]);

  const value = useMemo<Session>(
    () => ({
      status,
      reader,
      problem,
      fresh,
      retry: () => start(),
      signIn: async (provider) => {
        await enter(await signInWith(provider));
        await saveLastProvider(provider);
      },
      reviewSignIn: async (username, password) =>
        enter(await doReviewSignIn(username, password)),
      signOut: async () => {
        inside.current = false;
        /** 남의 계정으로 알림이 울리지 않게 — 예약과 설정을 먼저 지운다 */
        await Promise.all([clearReminder(), clearHomeWidget()]);
        const stored = await readTokens();
        if (stored) {
          /** 서버에서도 끊는다. 실패해도 기기에서는 지운다. */
          await api('/auth/logout', {
            method: 'POST',
            anonymous: true,
            body: { refreshToken: stored.refresh },
          }).catch(() => undefined);
        }
        await clearTokens();
        queryClient.clear();
        setReader(null);
        setStatus('out');
        /** 앞의 화면들이 더 적지 않게 된 뒤에 지운다. 위젯은 그사이 홈이 다시 적었을 수 있다 */
        await clearReaderDevice();
      },
      forget: async (remove) => {
        /**
         * 서버가 지운 뒤 답이 오기 전에 다른 화면이 401을 받을 수 있다. 그것을 토큰이 죽은
         * 것으로 들으면 삭제가 끝나기 전에 로그인 화면이 선다.
         */
        inside.current = false;
        try {
          await remove();
        } catch (error) {
          inside.current = true;
          if (error instanceof Unauthenticated) void start(true);
          throw error;
        }
        /**
         * 계정을 지운 사람은 이 앱과의 연결을 끊은 것이다 — 이 기기를 '로그인했던 기기'로
         * 붙들어 로그인 화면에 세울 이유가 없다. 알림·토큰·'최근 로그인'을 지우고, 처음
         * 깐 기기처럼 익명으로 들어간다. 안내는 이미 봤으니 다시 띄우지 않는다.
         */
        await clearReminder();
        await Promise.all([clearTokens(), clearLastProvider()]);
        queryClient.clear();
        setReader(null);
        setStatus('loading');
        await open(true);
      },
    }),
    [status, reader, problem, fresh, start, enter, open, queryClient],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('SessionProvider 안에서만 쓸 수 있어요.');
  return session;
}
