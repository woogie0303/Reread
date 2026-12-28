import { StyleSheet, View } from 'react-native';

import { color, ledge, type } from '../config';
import { AppText } from './text';
import { Icon, type FilledIconName } from './icon';
import { Tap } from './pressable-row';

export type SectionOption<T extends string> = {
  value: T;
  title: string;
  icon?: FilledIconName;
  /** 갈래에 담긴 수 — 0이면 적지 않는다 */
  count?: number;
};

/**
 * 한 화면 안의 갈래를 고르는 막대. 이름을 모두 펴 두고 지금 보는 칸만 흰 종이로 떠오른다.
 * 서랍, 책, 책장, 읽기 기록이 같이 쓴다.
 */
export function SectionSwitch<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SectionOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {options.map(({ value: key, title, icon, count }) => {
        const on = key === value;
        return (
          <Tap
            key={key}
            style={[styles.option, on ? styles.on : null]}
            /* 칸은 36이고 막대의 여백 4씩을 더해 44가 된다 */
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => onChange(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={count ? `${title} ${count}개` : title}
          >
            {icon ? (
              <Icon
                name={icon}
                size={14}
                color={
                  icon === 'heart'
                    ? color.heart
                    : on
                      ? color.text.primary
                      : color.text.meta
                }
              />
            ) : null}
            <AppText
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.3}
              style={[styles.title, on ? styles.titleOn : null]}
            >
              {title}
              {count ? ` ${count}` : ''}
            </AppText>
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: color.surface.alt,
  },
  option: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  on: { backgroundColor: color.surface.card, ...ledge(color.surface.edge, 2) },
  title: {
    ...type.label2,
    flexShrink: 1,
    fontWeight: '600',
    color: color.text.secondary,
  },
  titleOn: { color: color.text.primary },
});
