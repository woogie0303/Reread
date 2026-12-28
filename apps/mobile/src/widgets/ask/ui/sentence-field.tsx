import { StyleSheet, TextInput, View } from 'react-native';

import { cardSurface, color, family } from '@/shared/config';
import { CameraIcon, PageInput, Tap } from '@/shared/ui';

/**
 * 물어볼 문장을 적는 곳. 책에서 온 영어라 입력창 안에서도 세리프다 —
 * 여기서 산세리프로 바뀌면 내가 쓴 말과 책의 말이 구별되지 않는다.
 *
 * 아래에 쪽수와 카메라가 선다. 옮겨 적으려고 책을 편 그 순간이
 * 몇 쪽인지 가장 잘 아는 때라, 따로 기록하러 가지 않고 여기서 적게 한다.
 * 쪽수는 꼭 적어야 해서 처음부터 'p.' 칸으로 펴져 있고, 미리 채워 두지 않는다.
 */
export function SentenceField({
  value,
  onChangeText,
  onCapture,
  page,
  onChangePage,
}: {
  value: string;
  onChangeText?: (next: string) => void;
  onCapture?: () => void;
  /** 이 문장이 있는 쪽 — 숫자만 */
  page?: string;
  onChangePage?: (next: string) => void;
}) {
  return (
    <View style={styles.field}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        multiline
        maxFontSizeMultiplier={2}
        placeholder="막힌 문장을 그대로 옮겨 적어보세요"
        placeholderTextColor={color.text.meta}
        style={styles.input}
      />
      <View style={styles.tools}>
        {onChangePage ? (
          <View style={styles.page}>
            <PageInput value={page ?? ''} onChangeValue={onChangePage} />
          </View>
        ) : null}
        <Tap
          style={styles.camera}
          hitSlop={4}
          onPress={onCapture}
          accessibilityRole="button"
          accessibilityLabel="읽던 쪽 찍기"
        >
          <CameraIcon size={20} color={color.primaryText} />
        </Tap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { ...cardSurface, padding: 18, gap: 14 },
  input: {
    minHeight: 88,
    padding: 0,
    fontFamily: family.serif,
    fontSize: 20,
    lineHeight: 32,
    color: color.text.primary,
    textAlignVertical: 'top',
  },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  page: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: color.primaryTint,
  },
  camera: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primaryTint,
  },
});
