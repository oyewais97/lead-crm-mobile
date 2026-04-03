import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';

type ThemeMode = 'light' | 'dark';

const LIGHT = {
  background: '#FAFAFA',
  surface: '#FFFFFF',
  primary: '#0055FF',
  primaryHover: '#0040CC',
  accent: '#FF3366',
  accentHover: '#E62E5C',
  text: '#111827',
  textSecondary: '#6B7280',
  muted: '#6B7280',
  border: '#E5E7EB',
  ring: '#0055FF33',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  cardBg: '#FFFFFF',
  inputBg: '#F9FAFB',
  statusBar: 'dark-content' as const,
};

const DARK = {
  background: '#09090B',
  surface: '#121214',
  primary: '#3377FF',
  primaryHover: '#6699FF',
  accent: '#FF4D79',
  accentHover: '#FF809F',
  text: '#F9FAFB',
  textSecondary: '#A1A1AA',
  muted: '#A1A1AA',
  border: '#27272A',
  ring: '#3377FF33',
  success: '#34D399',
  warning: '#FBBF24',
  error: '#F87171',
  cardBg: '#121214',
  inputBg: '#1A1A1E',
  statusBar: 'light-content' as const,
};

type Theme = typeof LIGHT;

type ThemeContextType = {
  theme: Theme;
  mode: ThemeMode;
  toggleTheme: () => void;
  isDark: boolean;
};

const ThemeContext = createContext<ThemeContextType>({
  theme: LIGHT,
  mode: 'light',
  toggleTheme: () => {},
  isDark: false,
});

export const useTheme = () => useContext(ThemeContext);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>(systemScheme === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    AsyncStorage.getItem('theme_mode').then(stored => {
      if (stored === 'light' || stored === 'dark') setMode(stored);
    });
  }, []);

  const toggleTheme = () => {
    const next = mode === 'light' ? 'dark' : 'light';
    setMode(next);
    AsyncStorage.setItem('theme_mode', next);
  };

  const theme = mode === 'dark' ? DARK : LIGHT;

  return (
    <ThemeContext.Provider value={{ theme, mode, toggleTheme, isDark: mode === 'dark' }}>
      {children}
    </ThemeContext.Provider>
  );
}
