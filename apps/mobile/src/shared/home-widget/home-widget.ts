import { requireOptionalNativeModule } from 'expo';

/** 위젯에 보일 것. 위젯은 서버에 묻지 않고 여기 적힌 것만 안다 — 로그인 정보는 넘기지 않는다. */
export type HomeWidgetState = {
  reader: string;
  /** 마지막으로 읽은 날(YYYY-MM-DD) */
  readOn: string | null;
  /** 마당을 켰는지. 꺼졌으면 책만 보인다 */
  garden: boolean;
  book: {
    id: string;
    title: string;
    author: string;
    page: number;
    /** 표지가 달라지면 바뀌는 글자 */
    look: string;
  } | null;
  /** 아직 못 받았으면 뺀다 — 전에 찍은 마당이 그대로 남는다 */
  size?: number;
  pieces?: { id: string; kind: string; x: number; z: number; turn: number }[];
};

const native = requireOptionalNativeModule<{
  save: (state: HomeWidgetState) => Promise<void>;
  claim: (reader: string) => Promise<void>;
  clear: () => Promise<void>;
}>('HomeWidget');

/** 위젯은 앱의 일이 아니라 곁의 일이다 — 적지 못해도 화면을 막지 않는다 */
export async function saveHomeWidget(state: HomeWidgetState) {
  await native?.save(state).catch(() => undefined);
}

/** 앱을 켜 누구인지 안 때. 적힌 것이 다른 독자의 것이면 지운다. */
export async function claimHomeWidget(reader: string) {
  await native?.claim(reader).catch(() => undefined);
}

/** 앞사람의 마당과 책 제목을 바로 지운다. 로그아웃, 계정 삭제, 다른 계정으로 들어올 때 부른다. */
export async function clearHomeWidget() {
  await native?.clear().catch(() => undefined);
}
