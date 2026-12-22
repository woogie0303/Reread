import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ApiUsage } from '@/shared/api/types';
import { color, type } from '@/shared/config';
import { AppText, Tap } from '@/shared/ui';

/**
 * 이렇게도 써요 — 담은 표현을 같은 뜻으로 쓴 다른 문장들(ADR-0005).
 *
 * - **세리프를 쓰지 않는다.** 세리프는 책에서 온 영어의 몫이다. 이 문장들은 모델이
 *   지은 것이라 Pretendard로 쓴다 — 바로 위의 책 문장과 한눈에 갈려야 한다.
 * - **표현은 밑줄만 긋는다.** 글자색까지 바꾸면 지금 읽는 책 문장의 표시와 같아진다.
 * - **한국어는 눌러야 연다.** '뜻 보기'와 같은 까닭이다 — 한국어가 먼저 보이면 눈은
 *   아는 쪽을 읽고 영어는 장식이 된다.
 *
 * 쓰임이 없으면(이 기능 전에 담은 표현) 아무것도 그리지 않는다.
 */
export function UsageList({
  usages,
  style,
}: {
  usages: ApiUsage[];
  style?: StyleProp<ViewStyle>;
}) {
  if (!usages.length) return null;
  return (
    <View style={[styles.wrap, style]}>
      <AppText style={styles.title}>이렇게도 써요</AppText>
      {usages.map((usage, i) => (
        <UsageRow key={i} usage={usage} />
      ))}
    </View>
  );
}

function UsageRow({ usage }: { usage: ApiUsage }) {
  const [open, setOpen] = useState(false);
  const [before, hit, after] = split(usage.text, usage.surface);
  return (
    <Tap
      onPress={() => setOpen((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={usage.text}
      accessibilityHint={open ? '눌러서 뜻 닫기' : '눌러서 뜻 보기'}
      style={styles.row}
    >
      <AppText style={styles.text}>
        {before}
        {hit ? <AppText style={styles.marked}>{hit}</AppText> : null}
        {after}
      </AppText>
      {open ? (
        <AppText style={styles.translation}>{usage.translation}</AppText>
      ) : null}
    </Tap>
  );
}

/** 대소문자는 무시하고 찾되, 잘라낸 글자는 문장에 있던 그대로 — 못 찾으면 통째로 둔다 */
function split(text: string, surface?: string): [string, string, string] {
  const needle = surface?.trim().toLowerCase();
  const at = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (!needle || at < 0) return [text, '', ''];
  return [
    text.slice(0, at),
    text.slice(at, at + needle.length),
    text.slice(at + needle.length),
  ];
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  title: {
    ...type.caption2,
    fontWeight: '700',
    color: color.text.meta,
    marginBottom: 2,
  },
  row: { paddingVertical: 6, gap: 3 },
  text: { ...type.label1, lineHeight: 21, color: color.text.body },
  marked: {
    textDecorationLine: 'underline',
    textDecorationColor: color.primaryLine,
  },
  translation: { ...type.label2, color: color.text.meta },
});
