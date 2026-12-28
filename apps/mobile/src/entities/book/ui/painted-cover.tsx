import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { color, family } from '@/shared/config';
import {
  ART_WIDTH,
  coverArt,
  coverOfNumber,
  coverTone,
  pickCover,
} from '../lib/cover-art';
import { LINE, fitTitle, isHangul, shortTitle } from '../lib/cover-title';

/** 이보다 좁으면 제목을 읽을 수 없어 그림만 둔다 — 제목은 곁의 글이 말한다 */
const PLAIN_BELOW = 58;
/** 이보다 좁으면 그림을 낮추고 제목을 크게 쓴다 */
const SMALL_BELOW = 90;

/**
 * 진짜 표지가 없는 책의 표지. 그림은 책마다 정해져 있어 어느 화면에서나 같다.
 *
 * 글자 크기 설정을 따르지 않는다 — 여기 적힌 제목은 읽을거리가 아니라 표지 그림의
 * 일부다. 읽어야 할 제목은 언제나 표지 곁에 따로 있고, 그래서 읽어주지도 않는다.
 */
export const PaintedCover = memo(function PaintedCover({
  title,
  author,
  art,
  blank,
  untitled,
  width,
  height,
}: {
  title: string;
  author: string;
  /** 서버가 적어 둔 번호. 없으면 제목과 지은이로 정한다. */
  art?: number;
  /** 아직 담지 않아 번호가 없는 책 — 담은 뒤에 바뀔 그림을 미리 보이지 않는다 */
  blank?: boolean;
  /** 제목을 적지 않는다 — 위젯에서 책 제목을 숨길 때 */
  untitled?: boolean;
  width: number;
  height: number;
}) {
  const unit = width / ART_WIDTH;
  const plain = width < PLAIN_BELOW;
  const small = width < SMALL_BELOW;
  const pick = useMemo(
    () => (art === undefined ? pickCover(title, author) : coverOfNumber(art)),
    [art, title, author],
  );
  const xml = useMemo(
    () => coverArt(pick, height / unit, plain ? 1.12 : small ? 0.84 : 1),
    [pick, height, unit, plain, small],
  );
  const name = shortTitle(title);
  const fitted = fitTitle(
    name,
    ART_WIDTH - 15 - 8,
    height / unit - 12 - (small ? 86 : 108),
    small ? [23, 20.5, 18.5, 17] : [19, 16.5, 14.5, 13],
  );

  return (
    <View
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {blank ? (
        <View style={[styles.spine, { left: 6 * unit }]} />
      ) : (
        /** 그림이 바뀌면 새로 그린다 — 다시 쓰면 앞 그림의 옮긴 자리가 남아 어긋난다 */
        <SvgXml key={xml} xml={xml} width={width} height={height} />
      )}
      {plain || untitled || !name ? null : (
        <Text
          allowFontScaling={false}
          numberOfLines={fitted.lines}
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.title,
            {
              top: 11 * unit,
              left: 15 * unit,
              right: 6 * unit,
              fontSize: fitted.size * unit,
              lineHeight: fitted.size * LINE * unit,
              fontFamily: isHangul(name) ? family.sans : family.serif,
              color: blank ? color.text.primary : coverTone(pick).ink,
            },
          ]}
        >
          {name}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  spine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: color.surface.edge,
  },
  title: { position: 'absolute', fontWeight: '600' },
});
