import { StyleSheet, View } from 'react-native';

import { toBook } from '@/entities/book/api/book.api';
import { CoverThumb } from '@/entities/book/ui/cover-thumb';
import { UsageList } from '@/entities/lexical-item/ui/usage-list';
import { markSegments } from '@/entities/sentence/lib/segments';
import type { ApiItemDetail } from '@/shared/api/types';
import { cardSurface, color, type } from '@/shared/config';
import { MarkedText } from '@/entities/sentence/ui/marked-text';
import { daysBetween, gapLabel, monthLabel } from '@/shared/lib/date';
import {
  AltPanel,
  AppText,
  Checkbox,
  Icon,
  LoneSprout,
  Quote,
  Tap,
  ThreadRail,
} from '@/shared/ui';

/**
 * 항목 하나의 전부. 위에는 뜻, 아래에는 이걸 만난 문장들이 시간순으로 선다 —
 * 두 번 이상 만난 항목에서는 그 사이의 간격이 화면의 주인공이다.
 */
export function ItemDetail({
  detail,
  twinTerm,
  onOpenItem,
  onOpenSentence,
  selection,
}: {
  detail: ApiItemDetail;
  /** 헷갈리는 짝의 표제형. 짝이 있을 때만 따로 받아온다. */
  twinTerm?: string;
  onOpenItem?: (id: string) => void;
  /** 만난 문장을 누르면 서랍에서 누른 것과 같은 문장 화면으로 간다 */
  onOpenSentence?: (sentenceId: string) => void;
  /**
   * 지울 문장을 고르는 중이면 있다. 줄 앞에 체크 칸이 서고, 줄을 누르면 문장 화면으로
   * 가는 대신 체크가 바뀐다.
   */
  selection?: {
    selected: ReadonlySet<string>;
    onToggle: (sentenceId: string) => void;
    onToggleAll: () => void;
  };
}) {
  const { item } = detail;
  /** 문장을 못 찾은 만남은 그릴 것이 없다 */
  const encounters = detail.encounters.flatMap((met) =>
    met.sentence && met.book
      ? [{ ...met, sentence: met.sentence, book: met.book }]
      : [],
  );
  /**
   * 문장마다 이 표현이 나타난 꼴 — 서랍·홈과 같은 색을 칠한다. 같은 표현도 문장마다
   * 꼴이 달라서(made out / make out) 문장 id로 찾는다. 표시가 없으면 긴
   * 문장에서는 표현이 어디 있는지 다시 찾아 읽어야 했다.
   */
  const surfaceOf = new Map(
    item.encounters.flatMap((met) =>
      met.surface ? [[met.sentenceId, met.surface] as const] : [],
    ),
  );
  const gap =
    encounters.length > 1
      ? gapLabel(
          daysBetween(
            encounters[0].savedAt,
            encounters[encounters.length - 1].savedAt,
          ),
        )
      : undefined;

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <Quote accessibilityRole="header" style={styles.term}>
          {item.term}
        </Quote>
        <AppText style={styles.meaning}>{item.meaning}</AppText>
      </View>

      {gap ? (
        <View style={styles.reunion}>
          <LoneSprout mood="happy" size={46} />
          <AppText style={styles.reunionText}>{gap} 다시 만났어요</AppText>
        </View>
      ) : null}

      {/* 같은 뜻의 다른 문장 — 카드 밖, 만난 문장 위. 책 문장과 갈리게 세리프를 쓰지 않는다 */}
      <UsageList usages={item.usages ?? []} />

      <View style={styles.section}>
        {selection ? (
          <Tap
            hitSlop={12}
            onPress={selection.onToggleAll}
            accessibilityRole="button"
            style={styles.all}
          >
            <AppText style={styles.allLabel}>
              {selection.selected.size === encounters.length
                ? '선택 해제'
                : '전체 선택'}
            </AppText>
          </Tap>
        ) : null}
        {encounters.map((encounter, i) => {
          const checked = selection?.selected.has(encounter.sentenceId);
          return (
            <View key={encounter.sentenceId} style={styles.stop}>
              <ThreadRail />
              <View style={styles.stopBody}>
                <AppText style={styles.when}>
                  {monthLabel(encounter.savedAt)} {i ? '다시' : '처음'}
                </AppText>
                <Tap
                  style={[styles.card, checked ? styles.cardChecked : null]}
                  onPress={() =>
                    selection
                      ? selection.onToggle(encounter.sentenceId)
                      : onOpenSentence?.(encounter.sentenceId)
                  }
                  accessibilityRole={selection ? 'checkbox' : 'button'}
                  accessibilityState={
                    selection ? { checked: Boolean(checked) } : undefined
                  }
                  accessibilityLabel={encounter.sentence.text}
                  accessibilityHint={
                    selection
                      ? '눌러서 지울 문장으로 고르기'
                      : '눌러서 이 문장 보기'
                  }
                >
                  {selection ? (
                    <View style={styles.check}>
                      <Checkbox checked={Boolean(checked)} />
                    </View>
                  ) : null}
                  <CoverThumb
                    book={toBook(encounter.book)}
                    style={styles.thumb}
                  />
                  <View style={styles.cardBody}>
                    <MarkedText
                      segments={markSegments(
                        encounter.sentence.text,
                        surfaceOf.has(encounter.sentenceId)
                          ? [
                              {
                                surface: surfaceOf.get(encounter.sentenceId)!,
                                term: item.term,
                                meaning: item.meaning,
                              },
                            ]
                          : [],
                      )}
                      style={styles.sentence}
                    />
                    <AppText style={styles.source}>
                      {[
                        encounter.book.title,
                        encounter.sentence.page
                          ? `p.${encounter.sentence.page}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                    {encounter.sentence.note ? (
                      <AppText style={styles.note}>
                        {encounter.sentence.note}
                      </AppText>
                    ) : null}
                  </View>
                </Tap>
              </View>
            </View>
          );
        })}
      </View>

      {twinTerm && item.confusedWith ? (
        <Tap
          onPress={() => onOpenItem?.(item.confusedWith!.itemId)}
          accessibilityRole="button"
        >
          <AltPanel style={styles.twin}>
            <View style={styles.twinHead}>
              <Quote style={styles.twinTerm}>{twinTerm}</Quote>
              <AppText style={styles.twinLabel}>와는 이렇게 달라요</AppText>
              <Icon
                name="chevronRight"
                size={14}
                color={color.text.assistive}
              />
            </View>
            <AppText style={styles.twinNote}>{item.confusedWith.note}</AppText>
          </AltPanel>
        </Tap>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 20 },

  hero: { gap: 6 },
  term: {
    fontSize: 34,
    lineHeight: 44,
    fontWeight: '600',
    color: color.text.primary,
  },
  meaning: { ...type.body1, color: color.text.body },
  reunion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: color.again.bg,
  },
  reunionText: {
    flex: 1,
    ...type.body2,
    fontWeight: '700',
    color: color.again.text,
  },

  section: { gap: 0 },
  all: { alignSelf: 'flex-end', paddingBottom: 12 },
  allLabel: { ...type.label1, fontWeight: '600', color: color.primaryText },
  stop: { flexDirection: 'row', gap: 14 },
  stopBody: { flex: 1, minWidth: 0, gap: 10, paddingBottom: 24 },
  when: { ...type.label1, fontWeight: '700', color: color.again.text },
  /** 고른 줄은 남색 테두리 — 지금 고른 것만 남색이다 */
  cardChecked: { borderColor: color.primary, borderWidth: 1.5 },
  check: { justifyContent: 'center', paddingLeft: 14 },
  card: {
    ...cardSurface,
    flexDirection: 'row',
  },
  thumb: { marginTop: 14, marginLeft: 14 },
  cardBody: {
    flex: 1,
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 14,
    minWidth: 0,
  },
  sentence: { fontSize: 16, lineHeight: 25, color: color.text.primary },
  source: { ...type.caption2, color: color.text.meta },
  note: { ...type.caption1, color: color.text.secondary, marginTop: 2 },

  twin: { padding: 16, gap: 8 },
  twinHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  twinTerm: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: color.text.primary,
  },
  twinLabel: {
    flex: 1,
    ...type.label2,
    fontWeight: '700',
    color: color.text.primary,
  },
  twinNote: { ...type.label2, lineHeight: 21, color: color.text.secondary },
});
