import { StyleSheet, View } from 'react-native';

import { color, type } from '@/shared/config';
import { AppText, Card, Quote, ThreadRail } from '@/shared/ui';

/**
 * 다른 책에서 다시 만나면 처음 만난 때와 이어준다. 실제 화면을 사진으로 박지 않고 앱이
 * 쓰는 조각 그대로 조립한다 — 그래야 안내에서 본 모양과 나중에 만나는 화면이 어긋나지 않는다.
 *
 * 예문은 퍼블릭 도메인 원문(『이상한 나라의 앨리스』, 『제인 에어』)이다.
 */
export function ReunionPreview() {
  return (
    <View>
      <Stop
        when="9월"
        before="…look down and "
        after=" what she was coming to"
      />
      <Stop
        when="12월"
        before="…puzzling to "
        after=" the subject of a picture"
      />
    </View>
  );
}

function Stop({
  when,
  before,
  after,
}: {
  when: string;
  before: string;
  after: string;
}) {
  return (
    <View style={styles.stop}>
      <ThreadRail />
      <View style={styles.body}>
        <Card style={styles.card}>
          <AppText maxFontSizeMultiplier={1.2} style={styles.when}>
            {when}
          </AppText>
          <Quote maxFontSizeMultiplier={1.2} style={styles.sentence}>
            {before}
            <Quote maxFontSizeMultiplier={1.2} style={styles.marked}>
              make{'\u00A0'}out
            </Quote>
            {after}
          </Quote>
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stop: { flexDirection: 'row', gap: 12 },
  body: { flex: 1, paddingBottom: 20 },
  card: { padding: 16, gap: 4 },
  when: { ...type.caption1, fontWeight: '700', color: color.again.text },
  sentence: { fontSize: 16, lineHeight: 26, color: color.text.primary },
  marked: { backgroundColor: color.again.mark },
});
