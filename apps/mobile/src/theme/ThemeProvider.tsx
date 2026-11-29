import { createContext, useContext, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import type { ThemeMode } from '../settings/schema';
import { themes, type ColorScheme, type Theme } from './tokens';

// Aether is dark-first, so an unknown system scheme (null/unspecified) falls back to dark.
export function resolveColorScheme(mode: ThemeMode, systemScheme: string | null | undefined): ColorScheme {
  if (mode !== 'system') return mode;
  return systemScheme === 'light' ? 'light' : 'dark';
}

const ThemeContext = createContext<Theme>(themes.dark);

type ThemeProviderProps = PropsWithChildren<{
  // Settings > Appearance (R-23/R-28). Changing it re-renders consumers in place, no app restart.
  mode: ThemeMode;
}>;

export function ThemeProvider({ mode, children }: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const theme = themes[resolveColorScheme(mode, systemScheme)];
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
