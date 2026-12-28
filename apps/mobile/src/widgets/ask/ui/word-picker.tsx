import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { cardSurface, color, family, ledge } from '@/shared/config';
import { useWordPaint } from '@/shared/lib/use-word-paint';
import { sentenceAround, type Range } from '@/shared/ocr/selection';
import { Quote } from '@/shared/ui';

type Rect = { x: number; y: number; width: number; height: number };

/**
 * 적은 글 위에서 모르는 단어를 고르는 자리. 사진 위에서 고를 때와 손짓이 같다 —
 * 누르면 단어 하나가 따로 한 표현, 옆으로 끌면 지나간 만큼이 한 표현(`useWordPaint`).
 * 스크롤 안에 놓여서 위아래 손짓은 스크롤에 양보한다(`horizontal`).
 *
 * 단어는 책에서 온 글이라 세리프다. 고른 표현은 꿀색 타일이 되고, **같은 손짓으로
 * 고른** 단어끼리만 한 타일로 붙는다 — 따로 눌러서 이웃해 있는
 * 두 표현은 틈이 남아서 둘로 보인다.
 */
export function WordPicker({
  words,
  ranges,
  selected,
  onChange,
  onToggle,
}: {
  words: { text: string }[];
  /** 고른 표현들 — 한 범위가 한 표현 */
  ranges: Range[];
  selected: ReadonlySet<number>;
  onChange: (next: Range[]) => boolean;
  onToggle: (index: number) => void;
}) {
  /** 단어마다 놓인 자리 — 손가락 아래가 어느 단어인지 재는 데 쓴다 */
  const rects = useRef<Rect[]>([]);

  const hit = ({ x, y }: { x: number; y: number }) => {
    const found = rects.current.findIndex(
      (rect) =>
        rect &&
        x >= rect.x &&
        x <= rect.x + rect.width &&
        y >= rect.y &&
        y <= rect.y + rect.height,
    );
    return found < 0 ? null : found;
  };

  const gesture = useWordPaint({
    hit,
    ranges,
    onChange,
    /** 끌어도 그 문장 끝을 넘지 않는다 */
    clamp: (anchor) => sentenceAround(words, anchor),
    horizontal: true,
  });

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.wrap}>
        {words.map((word, i) => {
          const on = selected.has(i);
          /** 같은 표현의 다음 단어면 사이 틈까지 칠해 한 덩어리로 보이게 */
          const joined = ranges.some((r) => i >= r.from && i < r.to);
          const continued = ranges.some((r) => i > r.from && i <= r.to);
          return (
            <View
              key={i}
              onLayout={(e) => {
                rects.current[i] = e.nativeEvent.layout;
              }}
              accessible
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={word.text}
              accessibilityHint={on ? '눌러서 빼기' : '모르는 단어로 고르기'}
              onAccessibilityTap={() => onToggle(i)}
              style={[
                styles.word,
                on ? styles.wordOn : null,
                joined ? styles.joined : null,
                continued ? styles.continued : null,
                joined && !continued ? styles.first : null,
                continued && !joined ? styles.last : null,
              ]}
            >
              <Quote style={[styles.text, on ? styles.textOn : null]}>
                {word.text}
              </Quote>
            </View>
          );
        })}
      </View>
    </GestureDetector>
  );
}

/**
 * 타일의 너비는 골라도 바뀌지 않는다. 끄는 동안 줄이 다시 나뉘면 손가락 아래의 단어가
 * 달라진다 — 붙은 타일은 틈을 안쪽 여백으로 넘겨받고, 글자만 서로 다가선다.
 */
const PAD = 12;
const GAP = 8;
/** 붙은 두 단어 사이에서 한쪽이 갖는 여백 */
const NEAR = 3;

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  word: {
    ...cardSurface,
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: PAD,
    paddingVertical: 6,
    marginRight: GAP,
    borderRadius: 14,
    ...ledge(color.surface.edge, 3),
  },
  wordOn: {
    backgroundColor: color.again.fill,
    borderColor: color.again.fill,
    ...ledge(color.again.edge, 3),
  },
  joined: {
    marginRight: 0,
    paddingLeft: PAD + GAP / 2,
    paddingRight: PAD + GAP / 2,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  continued: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
  first: { paddingLeft: PAD * 2 + GAP - NEAR, paddingRight: NEAR },
  last: { paddingLeft: NEAR, paddingRight: PAD * 2 - NEAR },
  text: {
    fontFamily: family.serif,
    fontSize: 18,
    lineHeight: 26,
    color: color.text.primary,
  },
  textOn: { color: color.again.ink },
});
