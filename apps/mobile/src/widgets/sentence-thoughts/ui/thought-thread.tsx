import { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import type { ApiThought } from '@/shared/api/types';
import { cardSurface, color, type } from '@/shared/config';
import { agoLabel } from '@/shared/lib/date';
import { AppText, Icon, MoreIcon, Tap } from '@/shared/ui';

/**
 * 이 문장에 대고 남긴 내 생각. 문장을 다시 펼 때마다 그때의 생각이 아래로 하나씩 더 붙는다.
 * 쓰는 사람이 나 하나라 이름과 얼굴은 적지 않는다.
 */
export function ThoughtThread({
  thoughts,
  onRemove,
}: {
  thoughts: ApiThought[];
  onRemove: (thoughtId: string) => void;
}) {
  if (!thoughts.length) return null;

  return (
    <View style={styles.thread}>
      {thoughts.map((thought) => (
        <View key={thought._id} style={styles.card}>
          <View style={styles.head}>
            <AppText style={styles.time}>{agoLabel(thought.createdAt)}</AppText>
            <Tap
              hitSlop={14}
              onPress={() => onRemove(thought._id)}
              accessibilityRole="button"
              accessibilityLabel="이 생각 지우기"
            >
              <MoreIcon size={17} color={color.heartText} />
            </Tap>
          </View>
          <AppText style={styles.text}>{thought.text}</AppText>
        </View>
      ))}
    </View>
  );
}

/** 맨 아래 붙는 쓰기 칸. 쓰는 동안은 보내기가 도는 표시로 바뀐다(두 번 눌리지 않게). */
export function ThoughtInput({
  onSend,
  sending,
}: {
  onSend: (text: string) => Promise<void>;
  sending?: boolean;
}) {
  const [text, setText] = useState('');
  const ready = text.trim().length > 0 && !sending;

  const send = async () => {
    if (!ready) return;
    try {
      await onSend(text.trim());
      setText('');
      /** 남기고 나면 키보드를 내려 방금 단 생각이 보이게 한다 */
      Keyboard.dismiss();
    } catch {
      /** 실패하면 쓴 글을 그대로 둔다 — 다시 보내면 된다. 알리는 일은 부르는 쪽이 한다. */
    }
  };

  return (
    <View style={styles.bar}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="이 문장에 대한 생각을 남겨요"
        placeholderTextColor={color.text.meta}
        multiline
        maxLength={1000}
        style={styles.input}
        accessibilityLabel="이 문장에 대한 생각"
      />
      <Tap
        onPress={send}
        disabled={!ready}
        hitSlop={6}
        style={[styles.send, ready && styles.sendReady]}
        accessibilityRole="button"
        accessibilityLabel="생각 남기기"
      >
        {sending ? (
          <ActivityIndicator size="small" color={color.text.meta} />
        ) : (
          <Icon
            name="send"
            size={17}
            color={ready ? color.text.onInk : color.primary}
          />
        )}
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  thread: { gap: 10 },
  card: {
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderRadius: 20,
    backgroundColor: color.heartBg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: { ...type.label2, fontWeight: '600', color: color.heartText },
  text: { ...type.body2, lineHeight: 24, color: color.text.primary },

  bar: {
    ...cardSurface,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingLeft: 18,
    paddingRight: 8,
    paddingVertical: 8,
    borderRadius: 20,
  },
  input: {
    flex: 1,
    ...type.body2,
    color: color.text.primary,
    maxHeight: 110,
    paddingTop: 8,
    paddingBottom: 8,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primaryTint,
  },
  sendReady: { backgroundColor: color.primary },
});
