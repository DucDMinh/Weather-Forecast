import { ScrollView, Text, TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { darkTheme } from '../theme/tokens';
import { SearchField } from './SearchField';
import { StatTile } from './StatTile';
import { Tabs, type TabItem } from './Tabs';

// lucide-react-native ships ESM only, which jest-expo does not transform; icons are decorative here.
jest.mock('lucide-react-native', () => ({ Search: () => null, X: () => null }));

// G14 (error-memory 2026-11-30): react-native exposes ScrollView/TextInput through lazy getters, so the
// first test that renders them would require (and, on a cold transform cache such as a fresh worktree,
// Babel-compile) their module graph inside its timed body: ~2.5 s idle, past the 15 s timeout when
// several jest runs share the CPU. Touching them at module load moves that one-time cost out of the
// per-test budget (module load is not timed).
expect([ScrollView, TextInput]).not.toContain(undefined);

// No ThemeProvider in these tests: useTheme() falls back to the dark theme.
const colors = darkTheme.colors;

describe('SearchField', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const renderField = (onDebouncedChange: jest.Mock, debounceMs?: number) =>
    render(
      <SearchField
        testID="search"
        placeholder="Tìm thành phố"
        clearLabel="Xoá tìm kiếm"
        onDebouncedChange={onDebouncedChange}
        debounceMs={debounceMs}
      />,
    );

  it('emits only the last text after the configured debounce', async () => {
    const onDebouncedChange = jest.fn();
    await renderField(onDebouncedChange, 500);
    const input = screen.getByLabelText('Tìm thành phố');

    await fireEvent.changeText(input, 'Ha');
    await act(() => jest.advanceTimersByTime(300));
    await fireEvent.changeText(input, 'Hanoi');
    await act(() => jest.advanceTimersByTime(499));
    expect(onDebouncedChange).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(1));
    expect(onDebouncedChange).toHaveBeenCalledTimes(1);
    expect(onDebouncedChange).toHaveBeenCalledWith('Hanoi');
  });

  it('defaults to a 300 ms debounce', async () => {
    const onDebouncedChange = jest.fn();
    await renderField(onDebouncedChange);
    await fireEvent.changeText(screen.getByLabelText('Tìm thành phố'), 'Hue');
    await act(() => jest.advanceTimersByTime(299));
    expect(onDebouncedChange).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(1));
    expect(onDebouncedChange).toHaveBeenCalledWith('Hue');
  });

  it('clear button resets the value, emits "" at once and drops the pending search', async () => {
    const onDebouncedChange = jest.fn();
    await renderField(onDebouncedChange);
    expect(screen.queryByLabelText('Xoá tìm kiếm')).toBeNull();

    const input = screen.getByLabelText('Tìm thành phố');
    await fireEvent.changeText(input, 'Da Nang');
    await fireEvent.press(screen.getByLabelText('Xoá tìm kiếm'));

    expect(screen.getByLabelText('Tìm thành phố').props.value).toBe('');
    expect(onDebouncedChange).toHaveBeenCalledTimes(1);
    expect(onDebouncedChange).toHaveBeenCalledWith('');
    expect(screen.queryByLabelText('Xoá tìm kiếm')).toBeNull();

    await act(() => jest.advanceTimersByTime(1000));
    expect(onDebouncedChange).toHaveBeenCalledTimes(1);
  });

  it('autoFocus is off by default and passed to the input when set (S5 from S4)', async () => {
    const { rerender } = await renderField(jest.fn());
    expect(screen.getByLabelText('Tìm thành phố').props.autoFocus).toBe(false);

    await rerender(
      <SearchField placeholder="Tìm thành phố" clearLabel="Xoá tìm kiếm" onDebouncedChange={jest.fn()} autoFocus />,
    );
    expect(screen.getByLabelText('Tìm thành phố').props.autoFocus).toBe(true);
  });

  it('border uses the a11y-adjusted border.input token, focus.ring at 2 when focused', async () => {
    await renderField(jest.fn());
    expect(screen.getByTestId('search')).toHaveStyle({ borderColor: colors.border.input, borderWidth: 1 });

    await fireEvent(screen.getByLabelText('Tìm thành phố'), 'focus');
    expect(screen.getByTestId('search')).toHaveStyle({ borderColor: colors.focus.ring, borderWidth: 2 });

    await fireEvent(screen.getByLabelText('Tìm thành phố'), 'blur');
    expect(screen.getByTestId('search')).toHaveStyle({ borderColor: colors.border.input, borderWidth: 1 });
  });
});

describe('Tabs', () => {
  const hours: TabItem[] = ['08:00', '09:00', '10:00', '11:00'].map((label) => ({ key: label, label }));

  it('shows the initial selectedIndex as selected and only that tab', async () => {
    await render(<Tabs items={hours} selectedIndex={2} onChange={jest.fn()} variant="hour" />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    expect(tabs.map((tab) => tab.props.accessibilityState?.selected)).toEqual([false, false, true, false]);
    expect(screen.getByRole('tab', { name: '10:00' })).toBeSelected();
  });

  it('pressing a tab calls onChange(index)', async () => {
    const onChange = jest.fn();
    await render(<Tabs items={hours} selectedIndex={2} onChange={onChange} variant="hour" />);
    await fireEvent.press(screen.getByRole('tab', { name: '08:00' }));
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it('day tabs read both lines; custom accessibilityLabel wins', async () => {
    const days: TabItem[] = [
      { key: 'd0', label: 'T2', sublabel: '30/11' },
      { key: 'd1', label: 'T3', sublabel: '01/12', accessibilityLabel: 'Thứ Ba, 1 tháng 12' },
    ];
    await render(<Tabs items={days} selectedIndex={0} onChange={jest.fn()} variant="day" />);
    expect(screen.getByRole('tab', { name: 'T2, 30/11' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Thứ Ba, 1 tháng 12' })).not.toBeSelected();
  });

  it('selected hour tab in dark uses accent.sky, idle uses onWeather.tabIdle', async () => {
    await render(<Tabs items={hours} selectedIndex={1} onChange={jest.fn()} variant="hour" />);
    expect(screen.getByText('09:00')).toHaveStyle({ color: colors.accent.sky });
    expect(screen.getByText('08:00')).toHaveStyle({ color: colors.onWeather.tabIdle });
  });
  it('scrolls the selected tab into view once layout is known, and again when selection changes', async () => {
    // The RN jest ScrollView mock puts scrollTo on its prototype as a shared jest.fn.
    const scrollTo: jest.Mock = Reflect.get(ScrollView, 'prototype').scrollTo;
    scrollTo.mockClear();
    const tree = (selectedIndex: number) => (
      <Tabs items={hours} selectedIndex={selectedIndex} onChange={jest.fn()} variant="hour" />
    );
    await render(tree(2));
    // The ScrollView host is not an accessibility element, so reach it from a tab (tab > content > scroll view).
    const scrollViewHost = screen.getAllByRole('tab')[0].parent?.parent;
    expect(scrollViewHost?.props.accessibilityRole).toBe('tablist');
    await fireEvent.layout(scrollViewHost!, { width: 100 });
    await fireEvent.layout(screen.getByRole('tab', { name: '08:00' }), { x: 8, width: 58 });
    expect(scrollTo).not.toHaveBeenCalled();

    await fireEvent.layout(screen.getByRole('tab', { name: '10:00' }), { x: 140, width: 58 });
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 119, animated: false });

    await screen.rerender(tree(0));
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: false });
  });
});

describe('StatTile', () => {
  it('renders label and value, read as one sentence', async () => {
    await render(<StatTile label="Độ ẩm" value="55%" icon={<Text>i</Text>} />);
    expect(screen.getByText('Độ ẩm')).toBeOnTheScreen();
    expect(screen.getByText('55%')).toBeOnTheScreen();
    expect(screen.getByLabelText('Độ ẩm, 55%')).toBeOnTheScreen();
  });

  it('returns null when value is undefined so the grid can hide the tile', async () => {
    await render(<StatTile label="Tuyết" value={undefined} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('still renders a zero value (only undefined hides)', async () => {
    await render(<StatTile label="Lượng mưa" value="0 mm" />);
    expect(screen.getByText('0 mm')).toBeOnTheScreen();
  });
});
