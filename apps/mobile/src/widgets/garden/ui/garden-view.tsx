import { Image, type ImageProps } from 'expo-image';
import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  ClipPath,
  Defs,
  G,
  Path,
  Image as SvgImage,
  SvgXml,
} from 'react-native-svg';

import type { Garden, Piece } from '../lib/land';
import type { ReadyArt } from '../model/use-ready-art';
import { ART, SHADOW } from './art';
import { GrowingPiece } from './growing-piece';
import { Snore, Sprout, type Mood } from './sprout';

/**
 * 마당 한 장. 그리기만 하고 누르는 자리는 밖에서 얹는다.
 *
 * `fresh`는 아직 못 본 날이다. `growing`이 되기 전에는 그 자리를 비워 둔다 — 다 자란
 * 모습이 먼저 보였다가 다시 자라면 이상하다.
 */
export function GardenView({
  garden,
  fresh,
  growing,
  mood,
  hops,
  wobbles,
  art,
}: {
  garden: Garden;
  fresh: ReadonlySet<string>;
  growing: boolean;
  mood: Mood;
  hops: number;
  wobbles: number;
  /** 미리 풀어 둔 그림 — 물건이 많은 마당에서 한꺼번에 나타나게 한다 */
  art?: ReadyArt;
}) {
  return (
    <View
      style={{ width: garden.width, height: garden.height }}
      pointerEvents="none"
      accessibilityElementsHidden
    >
      <Ground garden={garden} fresh={fresh} />
      {garden.pieces.map((piece) =>
        piece.name.startsWith('sprout') ? (
          <Sprout
            key={piece.key}
            piece={piece}
            spot={garden.sprout}
            mood={mood}
            hops={hops}
          />
        ) : piece.name === 'shelf' ? (
          <Shelf key={piece.key} piece={piece} wobbles={wobbles} />
        ) : piece.day && fresh.has(piece.day) ? (
          <GrowingPiece
            key={piece.key}
            piece={piece}
            half={garden.half}
            go={growing}
          />
        ) : (
          <Still
            key={piece.key}
            piece={piece}
            source={art?.[piece.name] ?? ART[piece.name]}
          />
        ),
      )}
      {mood === 'sleep' ? <Snore spot={garden.sprout} /> : null}
    </View>
  );
}

const boxOf = (piece: Piece) => ({
  left: piece.left,
  top: piece.top,
  width: piece.width,
  height: piece.height,
});

const Still = memo(function Still({
  piece,
  source,
}: {
  piece: Piece;
  source: ImageProps['source'];
}) {
  return <Image source={source} style={[styles.piece, boxOf(piece)]} />;
});

/** 땅과 돌길과 그림자. 그림자는 풀밭 안에서만 보인다 — 책장(冊張) 옆면에 떨어지면 떠 보인다. */
const Ground = memo(function Ground({
  garden,
  fresh,
}: {
  garden: Garden;
  fresh: ReadonlySet<string>;
}) {
  const { width, height } = garden;
  return (
    <>
      {/* 땅의 모양이 바뀌면 새로 그린다 — 다시 쓰면 앞 그림의 속성이 남는다 */}
      <SvgXml
        key={`${width}x${height}`}
        xml={garden.land}
        width={width}
        height={height}
        style={styles.piece}
      />
      <Svg width={width} height={height} style={styles.piece}>
        <Defs>
          <ClipPath id="ground">
            <Path d={garden.outline} />
          </ClipPath>
        </Defs>
        <G clipPath="url(#ground)">
          {garden.flats.map((piece) => (
            <SvgImage
              key={piece.key}
              href={ART[piece.name]}
              x={piece.left}
              y={piece.top}
              width={piece.width}
              height={piece.height}
            />
          ))}
          {garden.pieces.map((piece) => {
            const shadow = SHADOW[piece.name];
            return shadow && !(piece.day && fresh.has(piece.day)) ? (
              <SvgImage
                key={piece.key}
                href={shadow}
                x={piece.left}
                y={piece.top}
                width={piece.width}
                height={piece.height}
              />
            ) : null;
          })}
        </G>
      </Svg>
    </>
  );
});

/** 새싹 곁의 책장. 누르면(`wobbles`가 늘면) 한 번 흔들린다. */
function Shelf({ piece, wobbles }: { piece: Piece; wobbles: number }) {
  const reduce = useReducedMotion();
  const lean = useSharedValue(0);
  useEffect(() => {
    if (reduce || wobbles === 0) return;
    lean.set(
      withSequence(
        withTiming(0.055, { duration: 110 }),
        withTiming(-0.035, { duration: 170 }),
        withTiming(0, { duration: 160 }),
      ),
    );
  }, [lean, reduce, wobbles]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 + lean.get() }, { scaleY: 1 - lean.get() }],
  }));
  return (
    <Animated.View
      style={[
        styles.piece,
        boxOf(piece),
        { transformOrigin: [piece.width / 2, piece.y - piece.top, 0] },
        style,
      ]}
    >
      <Image source={ART.shelf} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ piece: { position: 'absolute' } });
