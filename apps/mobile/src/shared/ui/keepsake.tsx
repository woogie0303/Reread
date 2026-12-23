import { Image } from 'expo-image';
import { View } from 'react-native';

/** 그림은 480×600이고 물건 둘레가 비어 있다. `at`은 그림에서 물건의 가운데다. */
const ART = {
  books: {
    source: require('../../../assets/images/garden/books.webp'),
    at: [243, 422],
  },
  lamp: {
    source: require('../../../assets/images/garden/lamp.webp'),
    at: [223, 365],
  },
  bench: {
    source: require('../../../assets/images/garden/bench.webp'),
    at: [250, 404],
  },
} as const;

/** 잘라 쓰는 정사각형의 한 변 */
const CROP = 236;

/** 마당의 물건을 목록의 그림으로 쓸 때. 마당 밖이라 그림자는 두지 않는다. */
export function Keepsake({
  name,
  size = 42,
}: {
  name: keyof typeof ART;
  size?: number;
}) {
  const { source, at } = ART[name];
  const scale = size / CROP;
  return (
    <View
      style={{ width: size, height: size, overflow: 'hidden' }}
      accessibilityElementsHidden
    >
      <Image
        source={source}
        style={{
          position: 'absolute',
          width: 480 * scale,
          height: 600 * scale,
          left: size / 2 - at[0] * scale,
          top: size / 2 - at[1] * scale,
        }}
      />
    </View>
  );
}
