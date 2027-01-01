import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { useDb } from '../db/context';
import { getSettings, updateSetting } from '../db/repositories/settingsRepo';
import type { ThemeMode } from '../types/vocab';
import { darkPalette, lightPalette, radius, spacing, typography, type AppTheme } from './tokens';

interface ThemeContextValue {
  theme: AppTheme;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  reloadTheme: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const db = useDb();
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');

  const reloadTheme = useCallback(async () => {
    try {
      const settings = await getSettings(db);
      setThemeModeState(settings.theme);
    } catch {
      // keep default system theme on transient init error
    }
  }, [db]);

  useEffect(() => {
    void reloadTheme();
  }, [reloadTheme]);

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => {
      setThemeModeState(mode);
      await updateSetting(db, 'theme', mode);
    },
    [db],
  );

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');

  const theme = useMemo<AppTheme>(
    () => ({
      isDark,
      colors: isDark ? darkPalette : lightPalette,
      spacing,
      radius,
      typography,
    }),
    [isDark],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, themeMode, setThemeMode, reloadTheme }),
    [theme, themeMode, setThemeMode, reloadTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside <ThemeProvider>');
  }
  return ctx;
}
