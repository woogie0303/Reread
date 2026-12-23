import { StyleSheet, View } from 'react-native';

import { color } from '@/shared/config';

export function ProgressBar({
  value,
  height = 12,
  track = color.read.track,
  fill = color.read.fill,
  edge = color.read.edge,
}: {
  /** 0~1 */
  value: number;
  height?: number;
  track?: string;
  fill?: string;
  /** 막대 아래쪽의 두께 */
  edge?: string;
}) {
  return (
    <View
      style={[
        styles.track,
        { height, borderRadius: height / 2, backgroundColor: track },
      ]}
    >
      <View
        style={{
          width: `${Math.min(1, Math.max(0, value)) * 100}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: fill,
          boxShadow: `inset 0px -3px 0px ${edge}`,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', width: '100%' },
});
