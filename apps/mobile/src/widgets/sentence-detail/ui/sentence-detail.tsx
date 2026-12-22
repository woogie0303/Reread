import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BookCover } from '@/entities/book/ui/book-cover';
import type { ItemSummary } from '@/entities/lexical-item/api/item.api';
import { UsageList } from '@/entities/lexical-item/ui/usage-list';
import { markSegments } from '@/entities/sentence/lib/segments';
import type { SentenceCardData } from '@/entities/sentence/model/types';
import { color, type } from '@/shared/config';
import { AltPanel, AppText, CountBadge, Icon, Quote, Tap } from '@/shared/ui';

/**
 * 문장 하나 — 서랍에서 줄을 누르면 온다.
 *
 * 위에서 아래로 **문장 → 뜻 → 담은 표현(재회)** 순이다. 담은 표현마다 아래에 같은 뜻의
 * 다른 문장(쓰임, ADR-0005)이 선다.
 *
 * - **뜻은 여전히 눌러야 열린다.** 상세 화면에 들어왔다고 한국어를 먼저 내밀면,
 *   눈은 아는 쪽(한국어)을 읽고 문장은 장식이 된다 — 이 앱이 거부하는 단어장이다.
 * - **재회는 여기 한가운데 선다.** 두 번 넘게 만난 표현에는 'N번 만남'이 붙는다.
 *   한 문장에 표현이 여럿이면, 서랍의 '다시 만난 표현'에서 들어온 독자는 그중 어느
 *   것이 다시 만난 것인지 알아야 한다 — 한동안 그 표시가 표현 화면에만 있었다.
 *
 * 물을 때 고른 표현은 답이 오는 순간 이미 담겨 있다 — 여기서 따로 담는 일은 없다.
 * 한때 모델이 짚어준 후보를 여기서 골라 담게 했는데, 고르지 않은 문장이 서랍
 * 어디에도 서지 못했다.
 */
export function SentenceDetail({
  row,
  initialReveal,
  saved,
  onOpenItem,
  expressions = true,
}: {
  row: SentenceCardData;
  /**
   * 뜻 보기·담은 표현·다른 표현을 보일지. '마음에 들었던 문장'에서 온 길이면 끈다 —
   * 그때 이 화면의 주인은 표현이 아니라 문장과 거기 단 내 생각(스레드)이다.
   */
  expressions?: boolean;
  /** 뜻을 편 채로 시작할지 — 방금 물어서 온 길이면 편다 */
  initialReveal?: boolean;
  /** 이 문장에서 담은 표현들 */
  saved: ItemSummary[];
  onOpenItem: (itemId: string) => void;
}) {
  const [reveal, setReveal] = useState(Boolean(initialReveal));
  const segments = markSegments(row.text, row.marks);
  /** 번역의 담은 표현 — 영어 쪽과 같은 규칙으로 찾아 같은 밑줄을 긋는다 */
  const translationSegments = row.translation
    ? markSegments(
        row.translation,
        (row.translationSpans ?? []).map((surface) => ({
          surface,
          term: surface,
          meaning: '',
        })),
      )
    : [];

  return (
    <View style={styles.wrap}>
      {/* 출처 — 어느 책 몇 쪽에서 담았는지 */}
      <View style={styles.source}>
        {row.book ? (
          <BookCover book={row.book} width={44} height={64} radius={6} />
        ) : null}
        <View style={styles.sourceText}>
          <AppText numberOfLines={2} style={styles.bookTitle}>
            {row.book?.title ?? '어느 책'}
          </AppText>
          {row.book?.author ? (
            <AppText numberOfLines={1} style={styles.meta}>
              {row.book.author}
            </AppText>
          ) : null}
          <AppText style={styles.meta}>
            {[
              row.page ? `p.${row.page}` : null,
              row.savedLabel ? `${row.savedLabel} 담음` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
      </View>

      {/* 문장 — 책에서 온 글이라 세리프. 담은 표현은 밑줄. */}
      <Quote style={styles.sentence}>
        {segments.map((seg, i) =>
          seg.mark ? (
            <Quote key={i} style={styles.marked}>
              {seg.text}
            </Quote>
          ) : (
            <Quote key={i}>{seg.text}</Quote>
          ),
        )}
      </Quote>

      {/*
        뜻 — 물었으면 눌러서 연다. 아직 안 물었으면 여기엔 아무것도 없다 — 묻기는
        머리의 말풍선 아이콘이 한다. 한동안 큰 버튼이 여기 섰는데, 그냥 좋아서 담은
        문장에서는 그 버튼이 문장보다 크게 '물어보라'고 재촉했다.
        '마음에 들었던 문장'에서 온 길(`expressions` 꺼짐)이면 뜻 보기도 두지 않는다 —
        그 화면은 뜻을 알려는 자리가 아니라 문장과 내 생각의 자리다. 답을 기다린다는
        말은 남긴다: 머리의 말풍선으로 방금 물었다면 그 결과는 알려줘야 한다.
      */}
      {!row.asked ? null : row.pending ? (
        <AltPanel style={styles.pending}>
          <Icon name="clock" size={14} color={color.text.meta} />
          <AppText style={styles.pendingText}>답을 기다리는 중이에요</AppText>
        </AltPanel>
      ) : expressions && row.translation ? (
        <View style={styles.translation}>
          <Tap
            onPress={() => setReveal((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: reveal }}
            style={styles.revealRow}
          >
            <AppText style={styles.revealLabel}>
              {reveal ? '뜻 닫기' : '뜻 보기'}
            </AppText>
          </Tap>
          {reveal ? (
            <AppText style={styles.translationText}>
              {translationSegments.map((seg, i) =>
                seg.mark ? (
                  <AppText key={i} style={styles.markedKo}>
                    {seg.text}
                  </AppText>
                ) : (
                  seg.text
                ),
              )}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {/* 담은 표현 — 재회가 보이는 자리 */}
      {expressions && saved.length ? (
        <View style={styles.section}>
          <AppText style={styles.sectionTitle}>담은 표현</AppText>
          {saved.map((item) => {
            const others = item.books.filter((b) => b.id !== row.book?.id);
            return (
              <View key={item.id} style={styles.itemBlock}>
                <Tap
                  style={styles.itemRow}
                  onPress={() => onOpenItem(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.term}${item.met > 1 ? `, ${item.met}번 만남` : ''}, 만난 문장 모두 보기`}
                >
                  <View style={styles.itemText}>
                    <View style={styles.termRow}>
                      <Quote style={styles.term}>{item.term}</Quote>
                      {item.met > 1 ? (
                        <CountBadge label={`${item.met}번 만남`} />
                      ) : null}
                    </View>
                    <AppText style={styles.meaning}>{item.meaning}</AppText>
                    {others.length ? (
                      <AppText numberOfLines={1} style={styles.others}>
                        {others.length === 1
                          ? `「${others[0].title}」에서도 만났어요`
                          : `「${others[0].title}」 외 ${others.length - 1}권에서도 만났어요`}
                      </AppText>
                    ) : null}
                  </View>
                </Tap>
                {/*
                  쓰임은 표현 줄의 Tap 밖에 둔다 — 안에 두면 뜻을 열려고 누른 것이
                  표현 화면으로 넘어간다.
                */}
                <UsageList usages={item.usages} style={styles.usages} />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 22, paddingTop: 8 },

  source: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sourceText: { flex: 1, minWidth: 0, gap: 3 },
  bookTitle: { ...type.label1, fontWeight: '700', color: color.text.primary },
  meta: { ...type.caption1, color: color.text.meta },

  sentence: { fontSize: 21, lineHeight: 33, color: color.text.primary },
  marked: {
    color: color.primary,
    textDecorationLine: 'underline',
    textDecorationColor: color.primaryLine,
  },

  /** 번역 속 담은 표현 — 영어 쪽 `marked`와 같은 색·밑줄 */
  markedKo: {
    color: color.primary,
    textDecorationLine: 'underline',
    textDecorationColor: color.primaryLine,
  },

  pending: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 14 },
  pendingText: { ...type.label2, color: color.text.secondary },

  translation: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.subtle,
  },
  /** 눌러야 여는 것이라 버튼으로 보여야 한다 — 회색 글자만 두면 설명문처럼 읽힌다 */
  revealRow: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: color.fill.default,
  },
  revealLabel: { ...type.label2, fontWeight: '600', color: color.text.body },
  translationText: { ...type.body2Reading, color: color.text.body },

  section: { gap: 4 },
  sectionTitle: {
    ...type.caption1,
    fontWeight: '700',
    color: color.text.secondary,
    marginBottom: 4,
  },
  itemBlock: {
    paddingVertical: 12,
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border.subtle,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  /** 표현 아래로 한 칸 들여 — 이 표현에 딸린 것임이 보이게 */
  usages: {
    paddingLeft: 12,
    borderLeftWidth: 2,
    borderLeftColor: color.border.subtle,
  },
  itemText: { flex: 1, minWidth: 0, gap: 4 },
  termRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  term: {
    flexShrink: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: color.text.primary,
  },
  meaning: { ...type.label2, lineHeight: 20, color: color.text.body },
  others: { ...type.caption2, color: color.primary },
});
