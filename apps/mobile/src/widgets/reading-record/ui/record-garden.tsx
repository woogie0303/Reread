import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { color } from '@/shared/config';
import { layGarden, type Piece } from '@/widgets/garden/lib/land';
import { useReadyArt } from '@/widgets/garden/model/use-ready-art';
import { GardenView } from '@/widgets/garden/ui/garden-view';

const NONE: ReadonlySet<string> = new Set();

/** 읽은 날로 채운 마당 한 장. `onPick`을 주면 하나씩 누를 수 있다. */
export function RecordGarden({
  days,
  houses,
  width,
  picked,
  onPick,
  label,
}: {
  days: string[];
  houses: ReadonlySet<string>;
  width: number;
  picked?: string;
  onPick?: (day: string) => void;
  label: string;
}) {
  const garden = useMemo(
    () => layGarden({ days, houses, width, withShelf: false }),
    [days, houses, width],
  );
  const art = useReadyArt(garden);
  const marked = garden.pieces.find(
    (piece) => piece.day && piece.day === picked,
  );

  /** 물건은 작고 서로 겹친다 — 따로 누르는 자리를 두지 않고 가장 가까운 것을 고른다 */
  const press = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    let best: { day: string; far: number } | undefined;
    for (const piece of garden.pieces) {
      if (!piece.day) continue;
      const far = Math.hypot(piece.x - x, middleOf(piece, garden.half) - y);
      if (!best || far < best.far) best = { day: piece.day, far };
    }
    if (best && best.far < Math.max(30, garden.half)) onPick?.(best.day);
  };

  return (
    <Pressable
      style={{ width, height: garden.height }}
      disabled={!onPick}
      onPress={press}
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {art ? (
        <GardenView
          garden={garden}
          fresh={NONE}
          growing={false}
          mood="awake"
          hops={0}
          wobbles={0}
          art={art}
        />
      ) : null}
      {art && marked ? (
        <View
          pointerEvents="none"
          style={[
            styles.marker,
            {
              left: marked.x - MARKER / 2,
              top: Math.max(0, tipOf(marked) - MARKER - 3),
            },
          ]}
        />
      ) : null}
    </Pressable>
  );
}

/** 높이 600인 그림에서 물건의 꼭대기 */
const TIPS: Partial<Record<Piece['name'], number>> = {
  tree1: 236,
  tree2: 238,
  tree3: 248,
  flowers1: 328,
  flowers2: 328,
  books: 332,
  lamp: 244,
  bench: 314,
  house: 208,
};
const tipOf = (piece: Piece) =>
  piece.top + ((TIPS[piece.name] ?? 236) / 600) * piece.height;

/** 물건은 놓인 자리에서 위로 솟는다 */
const middleOf = (piece: Piece, half: number) => piece.y - half * 0.6;

/** 마당이 놓이는 연초록 판 */
export function GardenPlate({
  children,
  height,
}: {
  children: React.ReactNode;
  height: number;
}) {
  return (
    <LinearGradient
      colors={['#F3F6E9', '#E9F1DA']}
      style={[styles.plate, { minHeight: height }]}
    >
      {children}
    </LinearGradient>
  );
}

const MARKER = 14;

const styles = StyleSheet.create({
  plate: { borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  marker: {
    position: 'absolute',
    width: MARKER,
    height: MARKER,
    borderRadius: MARKER / 2,
    borderWidth: 3,
    borderColor: '#FFFDF7',
    backgroundColor: color.primary,
    boxShadow: '0px 1px 4px rgba(40,45,30,0.3)',
  },
});
