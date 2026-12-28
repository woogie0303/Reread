import { Text, type TextProps, type TextStyle } from 'react-native';

import { color, family } from '@/shared/config';
import { useFontScale } from '@/shared/lib/use-settled-window';

/**
 * 앱을 켠 채 iOS 글자 크기를 바꾸면 글자는 커지는데 칸은 옛 크기로 돌아가 앱 전체의 글자가
 * 잘린다. iOS가 다시 잰 크기를 React가 모르고, 다음에 무엇이든 다시 그릴 때 옛 칸을 되돌려
 * 놓기 때문이다(React Native 0.86). 배율이 바뀔 때 속성도 하나 바뀌면 그 글자를 다시 잰다.
 * `minimumFontScale`은 `adjustsFontSizeToFit`을 켤 때만 쓰이는 값이라 보이는 것은 같다.
 */
function useRemeasure(): Pick<TextProps, 'minimumFontScale'> {
  return { minimumFontScale: 0.1 / useFontScale() };
}

/**
 * 앱이 하는 말. 한국어 UI는 전부 이쪽이다.
 *
 * 화면에서 `<Text>`를 직접 쓰지 않는 이유는 하나다 — 산세리프/세리프의 경계가
 * 흐려지는 순간 Reread는 평범한 단어장처럼 보이기 시작한다.
 */
export function AppText({ style, ...rest }: TextProps) {
  const remeasure = useRemeasure();
  return (
    <Text
      {...remeasure}
      {...rest}
      style={[{ fontFamily: family.sans, color: color.text.primary }, style]}
    />
  );
}

/**
 * 책에서 그대로 옮겨온 영어 — 문장, 표현, 인용.
 * 앱이 지어낸 문장에는 쓰지 않는다.
 */
export function Quote({ style, ...rest }: TextProps) {
  const remeasure = useRemeasure();
  return (
    <Text
      {...remeasure}
      {...rest}
      style={[{ fontFamily: family.serif, color: color.text.primary }, style]}
    />
  );
}

/** 문장 안에서 한 조각만 강조할 때 — 부모의 크기·행간을 물려받는다. */
export const emphasis = (tone: string = color.text.primary): TextStyle => ({
  fontWeight: '700',
  color: tone,
});
