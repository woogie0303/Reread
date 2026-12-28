import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type ReactElement } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, gutter, type } from '@/shared/config';
import { ActionButton, AppText, Tap } from '@/shared/ui';
import { PickDemo } from './pick-demo';
import { AskPreview } from './ask-demo';
import { ReunionPreview } from './previews';

type Slide = {
  title: string;
  body: string;
  /** 움직이는 그림은 자기 쪽이 보일 때(`active`)만 돈다 — 쪽이 한꺼번에 그려져서 */
  preview: (active: boolean) => ReactElement;
};

/**
 * 이 앱이 하는 일을 세 걸음으로 — 찍어서 담고, 문장째로 묻고, 다시 만나면 이어준다.
 * 마지막이 이 앱이 있는 이유라서, 앞의 둘은 거기까지 가는 길이다.
 * 사진이 기기 밖으로 나가지 않는다는 말은 사실이다(글자 인식은 기기 안에서 한다).
 */
const SLIDES: Slide[] = [
  {
    title: '읽던 쪽을 찍고\n모르는 단어를 눌러요',
    body: '사진은 기기 밖으로 나가지 않아요.',
    preview: () => <PickDemo />,
  },
  {
    title: '단어가 아니라\n문장으로 물어요',
    body: '그 문장 안에서의 뜻만 알려드려요.',
    preview: (active) => <AskPreview active={active} />,
  },
  {
    title: '다시 만나면\n이어드려요',
    body: '다른 책에서 또 만난 표현을 처음 문장과 함께 보여드려요.',
    preview: () => <ReunionPreview />,
  },
];

/**
 * 처음 온 독자에게 한 번 보여주는 안내. 건너뛸 수 있고(마지막 쪽만 빼고 — 거기엔 이미 끝이
 * 있다), 마이 탭에서 언제든 다시 열 수 있다.
 *
 * 쪽 넘김은 가로 스크롤 하나다. 라이브러리를 붙일 만큼 복잡하지 않고, 손가락으로 밀든
 * 버튼으로 넘기든 같은 길을 가야 해서 `index`는 스크롤이 끝난 자리에서 읽는다.
 */
export function Onboarding({ onFinish }: { onFinish: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  const next = () => {
    if (last) return onFinish();
    const to = index + 1;
    setIndex(to);
    scroll.current?.scrollTo({ x: to * width, animated: true });
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        {/* 마지막 쪽에서는 숨기되 자리는 남긴다 — 글자가 나타났다 사라지며 머리가 흔들리지 않게 */}
        <Tap
          onPress={onFinish}
          disabled={last}
          accessibilityRole="button"
          accessibilityLabel="안내 건너뛰기"
          style={[styles.skip, last ? styles.hidden : null]}
        >
          <AppText maxFontSizeMultiplier={1.6} style={styles.skipLabel}>
            건너뛰기
          </AppText>
        </Tap>
      </View>

      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={settle}
        style={styles.pager}
      >
        {SLIDES.map((slide, i) => (
          <View key={slide.title} style={[styles.page, { width }]}>
            <LinearGradient
              colors={['#F2F7E8', '#E5F0D8']}
              style={styles.preview}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Fit>{slide.preview(i === index)}</Fit>
            </LinearGradient>
            <View style={styles.copy}>
              <AppText maxFontSizeMultiplier={1.4} style={styles.title}>
                {slide.title}
              </AppText>
              {/* 한글은 단어 단위로 줄을 바꾼다 — 기본값은 '담겨/요'처럼 단어 가운데서 끊는다 */}
              <AppText
                maxFontSizeMultiplier={1.6}
                style={styles.body}
                lineBreakStrategyIOS="hangul-word"
              >
                {slide.body}
              </AppText>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
        <View
          style={styles.dots}
          accessible
          accessibilityLabel={`${SLIDES.length}쪽 중 ${index + 1}쪽`}
        >
          {SLIDES.map((slide, i) => (
            <View
              key={slide.title}
              style={[styles.dot, i === index ? styles.dotOn : null]}
            />
          ))}
        </View>
        <ActionButton label={last ? '시작하기' : '다음'} onPress={next} />
      </View>
    </View>
  );
}

/** 낮은 화면에서는 그림을 잘라 내지 않고 통째로 줄인다 */
function Fit({ children }: { children: ReactElement }) {
  const [room, setRoom] = useState(0);
  const [height, setHeight] = useState(0);
  const scale = room && height ? Math.min(1, room / height) : 1;
  return (
    <View
      style={styles.fit}
      onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
    >
      <View
        style={[styles.whole, { transform: [{ scale }] }]}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: gutter,
    paddingBottom: 8,
  },
  skip: { paddingVertical: 8, paddingLeft: 16 },
  skipLabel: { ...type.label1, color: color.text.secondary },
  hidden: { opacity: 0 },

  pager: { flex: 1 },
  page: {
    flex: 1,
    paddingHorizontal: gutter,
    gap: 28,
  },
  preview: {
    flex: 1,
    maxHeight: 390,
    justifyContent: 'center',
    paddingHorizontal: 26,
    borderRadius: 30,
    overflow: 'hidden',
  },
  fit: { flex: 1, justifyContent: 'center', marginVertical: 14 },
  /** 자리가 모자라도 제 높이를 지켜야 얼마나 줄일지 안다 */
  whole: { flexShrink: 0 },
  copy: { gap: 10, paddingHorizontal: 8, paddingBottom: 16 },
  title: { ...type.title2, color: color.text.primary },
  body: { ...type.body2, color: color.text.secondary },

  footer: { paddingHorizontal: gutter, gap: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.surface.edge,
  },
  dotOn: { width: 22, backgroundColor: color.primary },
});
