import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useGetGenreStats } from '@/entities/reading/api/reading.api';
import { color, gutter, type } from '@/shared/config';
import { AppText, LoadFailed, ScreenHeader } from '@/shared/ui';
import { GenreCloud } from '@/widgets/genre-cloud/ui/genre-cloud';
import { ReadingRecordView } from '@/widgets/reading-record/ui/reading-record';

/**
 * 읽기 기록 — 홈의 마당(껐을 때는 '이번 주')을 누르면 온다. 위는 언제 읽었는지를 주·월·년으로,
 * 맨 아래는 무엇을 읽었는지를 전체 기간으로 본다 — 취향은 오래 쌓여야 보인다.
 */
export default function ReadingReportScreen() {
  const router = useRouter();
  const { data, error, refetch } = useGetGenreStats();
  const shares = data ?? [];
  const pages = shares.reduce((sum, share) => sum + share.pages, 0);
  const known = shares.some((share) => share.genre !== '장르 없음');

  return (
    <View style={styles.screen}>
      <ScreenHeader
        leading="back"
        onLeadingPress={() => router.back()}
        title="읽기 기록"
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <ReadingRecordView onRetry={refetch}>
          {!data && error ? (
            <LoadFailed compact error={error} onRetry={refetch} />
          ) : null}
          {pages ? (
            <View style={styles.stat}>
              <AppText style={styles.value}>{pages.toLocaleString()}쪽</AppText>
              <AppText style={styles.label}>총 읽은 쪽수</AppText>
            </View>
          ) : null}
          {pages && known ? (
            <View style={styles.section}>
              <AppText style={styles.sectionTitle}>주로 읽은 장르</AppText>
              <GenreCloud shares={shares} />
            </View>
          ) : null}
        </ReadingRecordView>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  content: {
    paddingHorizontal: gutter,
    paddingTop: 4,
    paddingBottom: 48,
  },
  stat: { alignItems: 'center', gap: 4 },
  value: { ...type.heading2, fontWeight: '700', color: color.text.primary },
  label: { ...type.caption1, color: color.text.meta },
  section: { gap: 16, paddingTop: 14 },
  sectionTitle: { ...type.heading2, color: color.text.primary },
});
