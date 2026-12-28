import Svg, { Path } from 'react-native-svg';

import { color } from '@/shared/config';

/** 읽은 날마다 하나씩 받는 씨앗 */
export function SeedIcon({ size = 17 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5c4 4 6 7.6 6 11.2A6 6 0 0 1 12 20a6 6 0 0 1-6-6.3c0-3.6 2-7.2 6-11.2z"
        fill="#C98A1B"
      />
    </Svg>
  );
}

const line = {
  stroke: color.primaryStrong,
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  fill: 'none',
} as const;

export function RecordIcon({ size = 19 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M4.5 7.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2zM4.5 10h15M8.5 3.5v4M15.5 3.5v4"
        {...line}
      />
    </Svg>
  );
}

export function ShopIcon({ size = 19 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M4 9.5 5.5 4h13L20 9.5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0A2.7 2.7 0 0 1 4 9.5zM5.5 12.5V20h13v-7.5M10 20v-4.5h4V20"
        {...line}
      />
    </Svg>
  );
}

/** 돌리고 확대한 마당을 처음 모습으로 */
export function FrameIcon({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"
        {...line}
      />
    </Svg>
  );
}
