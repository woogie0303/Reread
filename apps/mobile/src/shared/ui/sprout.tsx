import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse } from 'react-native-svg';

/**
 * 우리 앱의 캐릭터 새싹. 책에서 온 문장을 읽는 화면에는 세우지 않고, 마당 밖에서는
 * 그림자를 두지 않는다 — 글보다 먼저 눈에 들어온다.
 */
export type SproutMood = 'awake' | 'happy' | 'sleep';

const ART = {
  awake: require('../../../assets/images/garden/sprout-awake.webp'),
  happy: require('../../../assets/images/garden/sprout-happy.webp'),
  sleep: require('../../../assets/images/garden/sprout-sleep.webp'),
} as const;

export function LoneSprout({ size, mood }: { size: number; mood: SproutMood }) {
  return (
    <View
      style={{ width: size, height: size, overflow: 'hidden' }}
      accessibilityElementsHidden
    >
      {/* 그림에는 그림자가 놓일 빈자리가 둘려 있다 — 새싹만 남기고 자른다 */}
      <Image
        source={ART[mood]}
        style={{
          position: 'absolute',
          width: size * 2,
          height: size * 2.2,
          left: -size / 2,
          top: -size * 0.9,
        }}
      />
    </View>
  );
}

/** 작은 풀섬에 앉은 새싹 — 기다림이나 로그인처럼 화면 하나를 다 쓰는 자리에 선다 */
export function SproutIsle({
  width,
  mood,
}: {
  width: number;
  mood: SproutMood;
}) {
  return (
    <View
      style={{ width, height: width * 0.74 }}
      accessibilityElementsHidden
      pointerEvents="none"
    >
      <Svg
        width={width}
        height={width * 0.42}
        viewBox="0 0 190 80"
        style={styles.land}
      >
        <Ellipse cx={95} cy={49} rx={92} ry={30} fill="#5A6E9C" />
        <Ellipse cx={95} cy={44} rx={89} ry={29} fill="#E7DCC6" />
        <Ellipse cx={95} cy={40} rx={89} ry={29} fill="#FFFBF0" />
        <Ellipse cx={95} cy={35} rx={90} ry={29} fill="#86BA64" />
        <Ellipse cx={95} cy={31} rx={90} ry={28} fill="#B4DB8A" />
      </Svg>
      <View
        style={{
          position: 'absolute',
          left: width * 0.29,
          bottom: width * 0.2,
        }}
      >
        <LoneSprout size={width * 0.42} mood={mood} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  land: { position: 'absolute', bottom: 0, left: 0 },
});
