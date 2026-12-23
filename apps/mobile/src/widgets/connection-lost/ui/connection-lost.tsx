import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { color, gutter } from '@/shared/config';
import { useSession } from '@/shared/session/session';
import { ActionButton, EmptyState } from '@/shared/ui';

/**
 * 앱을 켰는데 서버에 닿지 못했다. 로그인 화면으로 보내지 않는다 — 쓰던 익명 독자가
 * 거기서 로그인하거나 앱을 지우면 기록을 잃은 줄 안다. 이어지면 `Gate`가 스스로 걷는다.
 */
export function ConnectionLost() {
  const { problem, retry } = useSession();
  const [trying, setTrying] = useState(false);

  const press = async () => {
    setTrying(true);
    await retry();
    setTrying(false);
  };

  return (
    <View style={styles.screen} accessibilityViewIsModal>
      <EmptyState
        mark="blocked"
        title="서버에 연결하지 못했어요"
        body={problem ?? undefined}
        action={
          <ActionButton label="다시 시도" loading={trying} onPress={press} />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    paddingHorizontal: gutter,
    backgroundColor: color.surface.base,
  },
});
