import { useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'tasking_v1:theme';

/**
 * Input: None.
 * Output: Current theme preference and setter function synchronized with DOM dark class.
 * Goal: Implement automatic Light/Dark/System theme switching matching Android Material 3 behavior.
 */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemePreference | null;
    return saved ?? 'system';
  });

  useEffect(() => {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    function applyTheme() {
      const shouldUseDark =
        preference === 'dark' || (preference === 'system' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', shouldUseDark);
    }

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [preference]);

  return { preference, setPreference };
}
