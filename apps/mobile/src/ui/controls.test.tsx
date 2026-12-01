import { useState, type ReactNode } from 'react';
import { Modal, ScrollView, StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkTheme, lightTheme, type Theme } from '@/theme/tokens';

import { OptionSheet } from './OptionSheet';
import { SegmentedControl } from './SegmentedControl';
import { SettingRow } from './SettingRow';

// G14 (error-memory 2026-11-30): react-native exposes Modal/ScrollView through lazy getters, so the
// first test that renders them would require (and, on a cold transform cache such as a fresh worktree,
// Babel-compile) their module graph inside its timed body: ~2.5 s idle, past the 15 s timeout when
// several jest runs share the CPU. Touching them at module load moves that one-time cost out of the
// per-test budget (module load is not timed).
expect([Modal, ScrollView]).not.toContain(undefined);

const THEMES: [string, Theme][] = [
  ['dark', darkTheme],
  ['light', lightTheme],
];

const APPEARANCE = [
  { value: 'system', label: 'Theo hệ thống' },
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
] as const;
type Appearance = (typeof APPEARANCE)[number]['value'];

const REFRESH = [
  { value: 'off', label: 'Tắt' },
  { value: '1h', label: '1 giờ' },
  { value: '1d', label: '1 ngày' },
] as const;
type Refresh = (typeof REFRESH)[number]['value'];

beforeAll(async () => {
  await i18n.changeLanguage('vi');
});

describe.each(THEMES)('UI controls (%s theme)', (scheme, theme) => {
  const wrap = (node: ReactNode) => <ThemeProvider mode={scheme as 'dark' | 'light'}>{node}</ThemeProvider>;

  describe('SettingRow', () => {
    it('renders label (max 2 lines), subtitle and accent value; whole row is a button with hint', async () => {
      const onPress = jest.fn();
      await render(
        wrap(<SettingRow label="Nhiệt độ" subtitle="°C · °F" value="°C" onPress={onPress} testID="row" />),
      );

      expect(screen.getByText('Nhiệt độ').props.numberOfLines).toBe(2);
      expect(screen.getByText('°C · °F')).toHaveStyle({ color: theme.colors.text.secondary });
      expect(screen.getByText('°C')).toHaveStyle({ color: theme.colors.accent.sky });

      const row = screen.getByRole('button', { name: 'Nhiệt độ, °C · °F' });
      expect(row.props.accessibilityHint).toBe('Đang chọn °C. Nhấn đúp để đổi');
      expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(60);

      await fireEvent.press(row);
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('row with a trailing control is not a button', async () => {
      await render(wrap(<SettingRow label="Giao diện" trailing={<Text>ctrl</Text>} />));
      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.getByText('ctrl')).toBeTruthy();
    });

    it('whole-row toggle can use role switch with checked state (StatusPill rows)', async () => {
      const onPress = jest.fn();
      await render(
        wrap(
          <SettingRow
            label="Cảnh báo mưa"
            trailing={<Text>BẬT</Text>}
            onPress={onPress}
            accessibilityRole="switch"
            accessibilityState={{ checked: true }}
          />,
        ),
      );
      const row = screen.getByRole('switch', { name: 'Cảnh báo mưa' });
      expect(row).toBeChecked();
      await fireEvent.press(row);
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('SegmentedControl as trailing control keeps an intrinsic width (no basis-0 cells)', async () => {
      await render(
        wrap(
          <SettingRow
            label="Thông báo"
            subtitle="Hiện thông báo trên thanh trạng thái"
            trailing={
              <SegmentedControl
                options={[
                  { value: 'off', label: 'TẮT' },
                  { value: 'on', label: 'MỞ' },
                ]}
                value="off"
                onChange={jest.fn()}
                tone="success"
                height={32}
                testID="notif"
              />
            }
          />,
        ),
      );
      const root = StyleSheet.flatten(screen.getByTestId('notif').props.style);
      expect(root.flex).toBeUndefined();
      expect(root.flexBasis).toBeUndefined();
      expect(root.width).toBeUndefined();
      for (const cell of screen.getAllByRole('radio')) {
        const style = StyleSheet.flatten(cell.props.style);
        expect(style.flex).toBeUndefined();
        expect(style.flexBasis).toBe('auto');
        expect(style.flexGrow).toBe(1);
        expect(style.minWidth).toBeGreaterThanOrEqual(44);
      }
    });
  });

  describe('SegmentedControl', () => {
    function renderSegmented(value: Appearance, onChange = jest.fn(), height: 32 | 36 = 36) {
      return render(
        wrap(
          <SegmentedControl options={APPEARANCE} value={value} onChange={onChange} height={height} testID="seg" />,
        ),
      );
    }

    it('marks only the selected cell checked, with themed accent pill', async () => {
      await renderSegmented('light');
      // Container is not `accessible` (that would merge the cells for TalkBack), so query by testID.
      expect(screen.getByTestId('seg').props.accessibilityRole).toBe('radiogroup');
      expect(screen.getByRole('radio', { name: 'Sáng' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Tối' })).not.toBeChecked();
      expect(screen.getByRole('radio', { name: 'Theo hệ thống' })).not.toBeChecked();
      expect(screen.getByTestId('seg-light-pill')).toHaveStyle({ backgroundColor: theme.colors.accent.sky });
      expect(screen.getByText('Sáng')).toHaveStyle({ color: theme.colors.text.onAccent });
    });

    it('pressing another cell calls onChange with its value; pressing the selected cell does not', async () => {
      const onChange = jest.fn();
      await renderSegmented('system', onChange);
      await fireEvent.press(screen.getByRole('radio', { name: 'Tối' }));
      expect(onChange).toHaveBeenCalledWith('dark');
      await fireEvent.press(screen.getByRole('radio', { name: 'Theo hệ thống' }));
      expect(onChange).toHaveBeenCalledTimes(1);
    });

    it.each([32, 36] as const)('every cell has a touch target >= 44 dp (visible height %i)', async (height) => {
      await renderSegmented('system', jest.fn(), height);
      for (const cell of screen.getAllByRole('radio')) {
        expect(StyleSheet.flatten(cell.props.style).height).toBeGreaterThanOrEqual(44);
      }
      expect(StyleSheet.flatten(screen.getByTestId('seg-system-pill').props.style).height).toBe(height - 6);
    });

    it('success tone uses status.success for the selected cell', async () => {
      await render(
        wrap(
          <SegmentedControl
            options={[
              { value: 'off', label: 'TẮT' },
              { value: 'on', label: 'MỞ' },
            ]}
            value="on"
            onChange={jest.fn()}
            tone="success"
            height={32}
            testID="notif"
          />,
        ),
      );
      expect(screen.getByTestId('notif-on-pill')).toHaveStyle({ backgroundColor: theme.colors.status.success });
      expect(screen.getByText('MỞ')).toHaveStyle({ color: theme.colors.text.onSuccess });
    });
  });

  describe('OptionSheet', () => {
    // Mirrors a settings screen: the row opens the sheet, the sheet closes itself via onClose.
    function Harness(props: { onSelect: jest.Mock; onOpenChange: jest.Mock; initiallyOpen?: boolean }) {
      const [open, setOpen] = useState(props.initiallyOpen ?? true);
      const [value, setValue] = useState<Refresh>('1h');
      return (
        <>
          <Text onPress={() => setOpen(true)}>open-sheet</Text>
          <OptionSheet
            visible={open}
            title="Tự động làm mới"
            options={REFRESH}
            selectedValue={value}
            onSelect={(next) => {
              props.onSelect(next);
              setValue(next);
            }}
            onClose={() => setOpen(false)}
            onOpenChange={props.onOpenChange}
          />
        </>
      );
    }

    it('selected option has a filled radio and checked state', async () => {
      await render(wrap(<Harness onSelect={jest.fn()} onOpenChange={jest.fn()} />));
      expect(screen.getByText('Tự động làm mới')).toBeTruthy();
      expect(screen.getByRole('radio', { name: '1 giờ' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Tắt' })).not.toBeChecked();
      expect(screen.getByTestId('option-sheet-option-1h-dot')).toHaveStyle({
        backgroundColor: theme.colors.accent.sky,
      });
      expect(screen.queryByTestId('option-sheet-option-off-dot')).toBeNull();
    });

    it('picking another option calls onSelect(value) and closes the sheet', async () => {
      const onSelect = jest.fn();
      const onOpenChange = jest.fn();
      await render(wrap(<Harness onSelect={onSelect} onOpenChange={onOpenChange} />));
      await fireEvent.press(screen.getByRole('radio', { name: '1 ngày' }));
      expect(onSelect).toHaveBeenCalledWith('1d');
      expect(screen.queryByText('Tự động làm mới')).toBeNull();
      expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    });

    it('picking the current option closes without onSelect', async () => {
      const onSelect = jest.fn();
      await render(wrap(<Harness onSelect={onSelect} onOpenChange={jest.fn()} />));
      await fireEvent.press(screen.getByRole('radio', { name: '1 giờ' }));
      expect(onSelect).not.toHaveBeenCalled();
      expect(screen.queryByText('Tự động làm mới')).toBeNull();
    });

    it('Android back (onRequestClose) and scrim tap close the sheet', async () => {
      const onOpenChange = jest.fn();
      await render(wrap(<Harness onSelect={jest.fn()} onOpenChange={onOpenChange} />));
      await fireEvent(screen.getByTestId('option-sheet'), 'requestClose');
      expect(screen.queryByText('Tự động làm mới')).toBeNull();

      await fireEvent.press(screen.getByText('open-sheet'));
      expect(screen.getByText('Tự động làm mới')).toBeTruthy();
      await fireEvent.press(screen.getByTestId('option-sheet-scrim'));
      expect(screen.queryByText('Tự động làm mới')).toBeNull();
      expect(onOpenChange.mock.calls).toEqual([[true], [false], [true], [false]]);
    });

    it('onOpenChange: silent while closed, true on open, false when unmounted while open', async () => {
      const onOpenChange = jest.fn();
      await render(wrap(<Harness onSelect={jest.fn()} onOpenChange={onOpenChange} initiallyOpen={false} />));
      expect(onOpenChange).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByText('open-sheet'));
      expect(onOpenChange.mock.calls).toEqual([[true]]);

      await screen.unmount();
      expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    });

    it('a fast second tap before the sheet unmounts is ignored; reopening resets it', async () => {
      const onSelect = jest.fn();
      const sheet = (visible: boolean) =>
        wrap(
          <OptionSheet
            visible={visible}
            title="Tự động làm mới"
            options={REFRESH}
            selectedValue="1h"
            onSelect={onSelect}
            onClose={jest.fn()}
          />,
        );
      await render(sheet(true));
      await fireEvent.press(screen.getByRole('radio', { name: '1 ngày' }));
      await fireEvent.press(screen.getByRole('radio', { name: 'Tắt' }));
      expect(onSelect.mock.calls).toEqual([['1d']]);

      await screen.rerender(sheet(false));
      await screen.rerender(sheet(true));
      await fireEvent.press(screen.getByRole('radio', { name: 'Tắt' }));
      expect(onSelect.mock.calls).toEqual([['1d'], ['off']]);
    });

    it('does not re-emit when the parent re-renders with a new inline callback', async () => {
      const onOpenChange = jest.fn();
      const sheet = (key: number) =>
        wrap(
          <OptionSheet
            visible
            title={`t${key}`}
            options={REFRESH}
            selectedValue="off"
            onSelect={jest.fn()}
            onClose={jest.fn()}
            onOpenChange={(open) => onOpenChange(open)}
          />,
        );
      await render(sheet(1));
      await screen.rerender(sheet(2));
      expect(onOpenChange.mock.calls).toEqual([[true]]);
    });
  });
});
