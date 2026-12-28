import { requireNativeView } from 'expo';
import type { Ref } from 'react';
import {
  processColor,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native';

import type { Spot } from '@/entities/garden/model/types';

export type YardHandle = {
  /** 새싹이 폴짝 뛰며 기뻐한다 */
  cheer: () => Promise<void>;
  /** 돌리고 확대한 것을 처음 모습으로 */
  comeBack: () => Promise<void>;
};

type On<T> = (event: NativeSyntheticEvent<T>) => void;

type Props = ViewProps & {
  ref?: Ref<YardHandle>;
  /** 땅의 한 변 */
  size: number;
  pieces: (Spot & { id: string; kind: string })[];
  /** 알약 줄이나 상점이 가리는 위아래. 마당은 그 사이에 들어간다 */
  insets: { top: number; bottom: number };
  /** 상점이 열려 있다 — 짧게 누르면 무엇이든 `onPress`로만 알린다 */
  editing: boolean;
  /** 놓으려고 고른 물건. 놓을 수 있는 칸이 밝아진다 */
  choice: string | null;
  /** 꾹 눌러 옮길 수 있는가 */
  liftable: boolean;
  /** 새싹이 말하는 동안에는 서 있다 */
  talking: boolean;
  asleep: boolean;
  /** 움직임 줄이기 */
  still: boolean;
  /** 화면에 보이지 않는다 — 그리지 않는다 */
  paused: boolean;
  /** VoiceOver가 읽을 물건의 이름 */
  names: Record<string, string>;
  sky: string[];
  onPress: On<{
    what: 'sprout' | 'shelf' | 'item' | 'ground';
    id: string | null;
    x: number;
  }>;
  onPlace: On<Spot>;
  onRefuse: On<{ why: 'taken' | 'trap' }>;
  onMove: On<Spot & { id: string }>;
  onHold: On<{ id: string | null }>;
  onTouch: () => void;
  /** 새싹 머리의 자리와, 처음 모습에서 벗어났는지 */
  onLook: On<{ x: number; y: number; moved: boolean }>;
};

const NativeYard = requireNativeView<Omit<Props, 'sky'> & { sky: unknown }>(
  'GardenView',
);

/**
 * 돌리고 확대해 보는 마당(`modules/garden-view`, SceneKit). 칸과 물건과 방향만 주고받아서
 * 상점과 서버는 모르고, 옮긴 결과도 `onMove`로만 알린다. 네이티브 모듈이라 고친 뒤에는
 * 개발 빌드를 다시 지어야 한다.
 */
export function YardView({ sky, ...rest }: Props) {
  return <NativeYard {...rest} sky={sky.map((one) => processColor(one))} />;
}
