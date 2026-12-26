import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';
export type MonacoThemePreference = 'global' | 'dark' | 'light';
export type TerminalThemePreference = 'global' | 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  monacoTheme: MonacoThemePreference;
  setMonacoTheme: (pref: MonacoThemePreference) => void;
  resolvedMonacoTheme: ResolvedTheme;
  terminalTheme: TerminalThemePreference;
  setTerminalTheme: (pref: TerminalThemePreference) => void;
  resolvedTerminalTheme: ResolvedTheme;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'studio_theme';
const MONACO_STORAGE_KEY = 'studio_monaco_theme';
const TERMINAL_STORAGE_KEY = 'studio_terminal_theme';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as Theme | null;
    if (saved === 'dark' || saved === 'light' || saved === 'system') {
      return saved;
    }
    return 'dark'; // Default to dark mode
  });

  const [monacoTheme, setMonacoThemeState] = useState<MonacoThemePreference>(() => {
    const saved = localStorage.getItem(MONACO_STORAGE_KEY) as MonacoThemePreference | null;
    if (saved === 'dark' || saved === 'light' || saved === 'global') {
      return saved;
    }
    return 'global'; // Default to global (following application theme)
  });

  const [terminalTheme, setTerminalThemeState] = useState<TerminalThemePreference>(() => {
    const saved = localStorage.getItem(TERMINAL_STORAGE_KEY) as TerminalThemePreference | null;
    if (saved === 'dark' || saved === 'light' || saved === 'global') {
      return saved;
    }
    return 'global'; // Default to global (following application theme)
  });

  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('dark');

  // Compute resolved Monaco theme
  const resolvedMonacoTheme: ResolvedTheme =
    monacoTheme === 'dark' ? 'dark' : monacoTheme === 'light' ? 'light' : resolvedTheme;

  // Compute resolved Terminal theme
  const resolvedTerminalTheme: ResolvedTheme =
    terminalTheme === 'dark' ? 'dark' : terminalTheme === 'light' ? 'light' : resolvedTheme;

  // Compute and apply resolved theme to document
  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      let active: ResolvedTheme = 'dark';
      if (theme === 'system') {
        active = mediaQuery.matches ? 'dark' : 'light';
      } else {
        active = theme;
      }

      setResolvedTheme(active);

      if (active === 'dark') {
        root.classList.add('dark');
        root.classList.remove('light');
        root.setAttribute('data-theme', 'dark');
        root.style.colorScheme = 'dark';
      } else {
        root.classList.remove('dark');
        root.classList.add('light');
        root.setAttribute('data-theme', 'light');
        root.style.colorScheme = 'light';
      }
    };

    applyTheme();

    const listener = () => {
      if (theme === 'system') {
        applyTheme();
      }
    };

    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, [theme]);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    localStorage.setItem(STORAGE_KEY, newTheme);
  };

  const setMonacoTheme = (pref: MonacoThemePreference) => {
    setMonacoThemeState(pref);
    localStorage.setItem(MONACO_STORAGE_KEY, pref);
  };

  const setTerminalTheme = (pref: TerminalThemePreference) => {
    setTerminalThemeState(pref);
    localStorage.setItem(TERMINAL_STORAGE_KEY, pref);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        setTheme,
        monacoTheme,
        setMonacoTheme,
        resolvedMonacoTheme,
        terminalTheme,
        setTerminalTheme,
        resolvedTerminalTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
