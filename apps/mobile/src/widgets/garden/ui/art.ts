import type { ImageSourcePropType } from 'react-native';

import type { PieceName } from '../lib/land';

/** 우리가 만든 모양을 구운 그림이다. 그림자는 따로 두어 모든 물건 아래에 깐다. */
export const ART: Record<PieceName, number> = {
  tree1: require('../../../../assets/images/garden/tree1.webp'),
  tree2: require('../../../../assets/images/garden/tree2.webp'),
  tree3: require('../../../../assets/images/garden/tree3.webp'),
  flowers1: require('../../../../assets/images/garden/flowers1.webp'),
  flowers2: require('../../../../assets/images/garden/flowers2.webp'),
  books: require('../../../../assets/images/garden/books.webp'),
  lamp: require('../../../../assets/images/garden/lamp.webp'),
  bench: require('../../../../assets/images/garden/bench.webp'),
  house: require('../../../../assets/images/garden/house.webp'),
  tuft: require('../../../../assets/images/garden/tuft.webp'),
  pebble: require('../../../../assets/images/garden/pebble.webp'),
  stones: require('../../../../assets/images/garden/stones.webp'),
  fenceX: require('../../../../assets/images/garden/fenceX.webp'),
  fenceZ: require('../../../../assets/images/garden/fenceZ.webp'),
  shelf: require('../../../../assets/images/garden/shelf.webp'),
  'sprout-awake': require('../../../../assets/images/garden/sprout-awake.webp'),
  'sprout-happy': require('../../../../assets/images/garden/sprout-happy.webp'),
  'sprout-sleep': require('../../../../assets/images/garden/sprout-sleep.webp'),
};

/** 바닥에 붙은 돌에는 그림자가 없다. 새싹의 그림자는 뛸 때 옅어져서 새싹이 직접 그린다. */
export const SHADOW: Partial<Record<PieceName, ImageSourcePropType>> = {
  tree1: require('../../../../assets/images/garden/tree1-shadow.webp'),
  tree2: require('../../../../assets/images/garden/tree2-shadow.webp'),
  tree3: require('../../../../assets/images/garden/tree3-shadow.webp'),
  flowers1: require('../../../../assets/images/garden/flowers1-shadow.webp'),
  flowers2: require('../../../../assets/images/garden/flowers1-shadow.webp'),
  books: require('../../../../assets/images/garden/books-shadow.webp'),
  lamp: require('../../../../assets/images/garden/lamp-shadow.webp'),
  bench: require('../../../../assets/images/garden/bench-shadow.webp'),
  house: require('../../../../assets/images/garden/house-shadow.webp'),
  tuft: require('../../../../assets/images/garden/tuft-shadow.webp'),
  pebble: require('../../../../assets/images/garden/pebble-shadow.webp'),
  fenceX: require('../../../../assets/images/garden/fenceX-shadow.webp'),
  fenceZ: require('../../../../assets/images/garden/fenceZ-shadow.webp'),
  shelf: require('../../../../assets/images/garden/shelf-shadow.webp'),
};

export const SPROUT_SHADOW: ImageSourcePropType = require('../../../../assets/images/garden/sprout-awake-shadow.webp');
