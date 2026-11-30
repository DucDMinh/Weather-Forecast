import { useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type TextStyle,
} from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import type { Theme } from '../theme/tokens';

export type TabItem = {
  key: string;
  label: string;
  // Second line for day tabs (weekday on top, short date below); hour tabs leave it empty.
  sublabel?: string;
  // Full spoken label, e.g. "{time}, {temp}, {condition}" (hourly.tabA11y).
  accessibilityLabel?: string;
};

export type TabsVariant = 'hour' | 'day';

type TabsProps = {
  items: readonly TabItem[];
  // Controlled: the screen owns the selection (preselected hour/day) and updates it from onChange.
  selectedIndex: number;
  onChange: (index: number) => void;
  variant: TabsVariant;
};

type TabFrame = { x: number; width: number };

const TAB_MIN_SIZE: Record<TabsVariant, { minWidth: number; minHeight: number }> = {
  hour: { minWidth: 58, minHeight: 52 },
  day: { minWidth: 72, minHeight: 56 },
};

// §4.24: the dark hourly template highlights with accent.sky; every other case uses onWeather.tabSelected.
function selectedTextColor(theme: Theme, variant: TabsVariant): string {
  return variant === 'hour' && theme.scheme === 'dark' ? theme.colors.accent.sky : theme.colors.onWeather.tabSelected;
}

export function Tabs({ items, selectedIndex, onChange, variant }: TabsProps) {
  const theme = useTheme();
  const { scrollRef, handleViewportLayout, handleTabLayout } = useScrollSelectedIntoView(selectedIndex);

  const activeColor = selectedTextColor(theme, variant);
  const labelStyle = variant === 'hour' ? hourLabelStyle(theme) : theme.type.label;

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      onLayout={handleViewportLayout}
      style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.onWeather.divider }}
      contentContainerStyle={{ paddingHorizontal: theme.space.sm }}
    >
      {items.map((item, index) => (
        <TabButton
          key={item.key}
          item={item}
          variant={variant}
          selected={index === selectedIndex}
          color={index === selectedIndex ? activeColor : theme.colors.onWeather.tabIdle}
          labelStyle={labelStyle}
          onPress={() => onChange(index)}
          onLayout={(event) => handleTabLayout(index, event)}
        />
      ))}
    </ScrollView>
  );
}

type TabButtonProps = {
  item: TabItem;
  variant: TabsVariant;
  selected: boolean;
  color: string;
  labelStyle: TextStyle;
  onPress: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

function TabButton({ item, variant, selected, color, labelStyle, onPress, onLayout }: TabButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={item.accessibilityLabel ?? [item.label, item.sublabel].filter(Boolean).join(', ')}
      style={[styles.tab, TAB_MIN_SIZE[variant], { paddingHorizontal: theme.space.md }]}
    >
      <Text numberOfLines={1} style={[labelStyle, styles.tabular, { color }]}>
        {item.label}
      </Text>
      {item.sublabel ? (
        <Text numberOfLines={1} style={[theme.type.caption, styles.tabular, { color }]}>
          {item.sublabel}
        </Text>
      ) : null}
      {selected ? (
        <View style={[styles.indicator, { backgroundColor: theme.colors.accent.sky, borderRadius: theme.radius.bar }]} />
      ) : null}
    </Pressable>
  );
}

// Keeps the selected tab visible: on selection change and, because layout is unknown on mount,
// again when the viewport or the selected tab reports its layout.
function useScrollSelectedIntoView(selectedIndex: number) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const viewportWidth = useRef(0);
  const tabFrames = useRef<(TabFrame | undefined)[]>([]);

  const scrollToSelected = () =>
    scrollTabIntoView(scrollRef.current, tabFrames.current[selectedIndex], viewportWidth.current);

  useEffect(() => {
    scrollTabIntoView(scrollRef.current, tabFrames.current[selectedIndex], viewportWidth.current);
  }, [selectedIndex]);

  const handleViewportLayout = (event: LayoutChangeEvent) => {
    viewportWidth.current = event.nativeEvent.layout.width;
    scrollToSelected();
  };

  const handleTabLayout = (index: number, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    tabFrames.current[index] = { x, width };
    if (index === selectedIndex) scrollToSelected();
  };

  return { scrollRef, handleViewportLayout, handleTabLayout };
}

// Centres the tab in the viewport. Not animated: reduce-motion requires 0 duration and MOTION 3 needs no glide.
function scrollTabIntoView(scrollView: ScrollViewInstance | null, frame: TabFrame | undefined, viewportWidth: number) {
  if (!scrollView || !frame || viewportWidth === 0) return;
  scrollView.scrollTo({ x: Math.max(0, frame.x - (viewportWidth - frame.width) / 2), animated: false });
}

// Hour tabs are 14/500: bodyS size with the medium weight + family of `label`.
function hourLabelStyle(theme: Theme): TextStyle {
  return { ...theme.type.bodyS, fontWeight: theme.type.label.fontWeight, fontFamily: theme.type.label.fontFamily };
}

const styles = StyleSheet.create({
  tab: { alignItems: 'center', justifyContent: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  indicator: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2 },
});
