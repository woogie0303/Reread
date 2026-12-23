import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { Book } from '@/entities/book/model/types';
import { CoverThumb } from '@/entities/book/ui/cover-thumb';
import { cardSurface, color, type } from '@/shared/config';
import { AppText, Quote, Tap, TrashIcon } from '@/shared/ui';

/** 한 줄에 필요한 것 전부. 책은 찾아 나서지 않고 받아 쓴다. */
export type PendingRow = {
  id: string;
  text: string;
  page?: number;
  capturedLabel: string;
  /** 우리 쪽 문제로 못 풀었을 때의 이유. 빨강은 이것 하나에만 쓴다 */
  failure?: string;
  book?: Book;
};

/** 답을 기다리는 문장들. 줄을 누르면 다시 묻고, 휴지통은 그 문장을 지운다. */
export function PendingList({
  asks,
  onPressAsk,
  onRemove,
  busyId,
}: {
  asks: PendingRow[];
  onPressAsk?: (id: string) => void;
  /** 이 줄의 문장을 지운다. 확인은 부르는 쪽이 한다. */
  onRemove?: (id: string) => void;
  /** 지금 다시 묻는 중인 줄 — 휴지통 자리에 도는 표시가 서고 다시 눌리지 않는다 */
  busyId?: string;
}) {
  return (
    <View style={styles.list}>
      {asks.map((ask) => (
        <View key={ask.id} style={styles.card}>
          <Tap
            style={styles.main}
            disabled={Boolean(busyId)}
            onPress={() => onPressAsk?.(ask.id)}
            accessibilityRole="button"
            accessibilityLabel={ask.text}
            accessibilityHint="눌러서 물어보기"
          >
            {ask.book ? <CoverThumb book={ask.book} /> : null}
            <View style={styles.body}>
              <Quote numberOfLines={4} style={styles.text}>
                {ask.text}
              </Quote>
              <AppText style={styles.source}>
                {[ask.page ? `p.${ask.page}` : null, ask.capturedLabel]
                  .filter(Boolean)
                  .join(' · ')}
                {ask.failure ? (
                  <AppText style={styles.failure}> · {ask.failure}</AppText>
                ) : null}
              </AppText>
            </View>
          </Tap>
          {busyId === ask.id ? (
            <ActivityIndicator
              size="small"
              color={color.text.assistive}
              style={styles.side}
            />
          ) : onRemove ? (
            <Tap
              style={styles.side}
              disabled={Boolean(busyId)}
              onPress={() => onRemove(ask.id)}
              accessibilityRole="button"
              accessibilityLabel="이 문장 지우기"
            >
              <TrashIcon size={18} color={color.text.meta} />
            </Tap>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  card: { ...cardSurface, flexDirection: 'row', alignItems: 'flex-end' },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 15,
    paddingLeft: 15,
  },
  body: { flex: 1, minWidth: 0, gap: 8 },
  text: { fontSize: 16, lineHeight: 25, color: color.text.primary },
  source: { ...type.caption2, color: color.text.meta },
  failure: { color: color.status.negative, fontWeight: '600' },
  side: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
