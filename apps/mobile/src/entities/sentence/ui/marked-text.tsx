import type { StyleProp, TextProps, TextStyle } from 'react-native';

import { color } from '@/shared/config';
import { AppText, Quote } from '@/shared/ui';
import type { Segment } from '../lib/segments';

/** 이보다 길면 줄을 바꿀 수 있게 둔다 */
const KEEP = 24;

/**
 * 고른 표현에 꿀색 형광펜을 칠한 문장. 앱 어디서나 같은 표현은 같은 색이다.
 * `sans`는 책의 글이 아닌 것(번역)이다.
 */
export function MarkedText({
  segments,
  sans,
  style,
  markStyle,
  ...rest
}: Omit<TextProps, 'children' | 'style'> & {
  segments: Segment[];
  sans?: boolean;
  style?: StyleProp<TextStyle>;
  markStyle?: StyleProp<TextStyle>;
}) {
  const Text = sans ? AppText : Quote;
  return (
    <Text {...rest} style={style}>
      {segments.map((seg, i) =>
        seg.mark ? (
          <Text key={i} style={[style, MARK, markStyle]}>
            {/* 줄 끝에서 갈라지면 칠한 자리가 빈칸까지 번진다 */}
            {seg.text.length < KEEP
              ? seg.text.replaceAll(' ', '\u00A0')
              : seg.text}
          </Text>
        ) : (
          seg.text
        ),
      )}
    </Text>
  );
}

const MARK = { backgroundColor: color.again.mark } as const;
