import { createContext, useContext, useEffect } from 'react';

/**
 * 떠 있는 탭 막대가 가리는 높이. 막대는 화면 위에 얹혀 있어서, 탭 화면은 스크롤 끝에
 * 이만큼을 더 비워야 마지막 줄까지 닿는다. 로그인 배너가 서거나 글자가 커지면
 * 함께 커지므로 값을 적어 두지 않고 잰 것을 쓴다(`app/(tabs)/_layout`).
 */
const TabBarSpace = createContext(0);

export const TabBarSpaceProvider = TabBarSpace.Provider;
export const useTabBarSpace = () => useContext(TabBarSpace);

const CoverTabBar = createContext<(cover: TabBarCover) => void>(() => {});

/** 뒤로 물러나 읽히지 않는가, 아예 화면 아래로 내려가는가 */
export type TabBarCover = 'quiet' | 'gone' | null;

export const CoverTabBarProvider = CoverTabBar.Provider;

/**
 * 화면이 판을 펼쳐 둔 동안 VoiceOver가 뒤의 탭 막대와 로그인 배너로 넘어가지 않게 한다.
 * 판의 `accessibilityViewIsModal`은 같은 부모 안의 형제만 가려서 막대까지 닿지 않는다.
 * 화면 아래쪽을 쓰는 판(홈의 상점)은 `gone`으로 막대를 내려 보낸다.
 */
export function useCoverTabBar(covered: boolean, gone = false) {
  const cover = useContext(CoverTabBar);
  useEffect(() => {
    if (!covered) return;
    cover(gone ? 'gone' : 'quiet');
    return () => cover(null);
  }, [cover, covered, gone]);
}
