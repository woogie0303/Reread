import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { color } from '../config';
import { BookmarkIcon } from './icon';

/** 만난 때를 잇는 책갈피와 점선. 옆에 선 것의 높이만큼 늘어난다. */
export function ThreadRail() {
  return (
    <View style={styles.rail} pointerEvents="none">
      <BookmarkIcon size={17} color={color.again.edge} />
      <View style={styles.dots}>
        <Svg width={4} height="100%">
          <Line
            x1={2}
            y1={2}
            x2={2}
            y2="100%"
            stroke={color.again.edge}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="0.1 6"
          />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { width: 20, alignItems: 'center', paddingTop: 3 },
  dots: { flex: 1, marginTop: 4 },
});
