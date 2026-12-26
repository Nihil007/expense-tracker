import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, getAccessToken } from '../api/client';
import { getProfile, updateTheme } from '../api/profile';
import type { ThemePreference } from '../types/api';

type ThemeContextValue = {
  preference: ThemePreference;
  savePreference: (preference: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>('system');

  useEffect(() => {
    let requestVersion = 0;
    const loadPreference = () => {
      const version = ++requestVersion;
      if (!getAccessToken()) {
        setPreference('system');
        return;
      }
      getProfile()
        .then((profile) => { if (version === requestVersion) setPreference(profile.theme_preference); })
        .catch((error: unknown) => {
          if (version === requestVersion && error instanceof ApiError && error.unauthenticated) setPreference('system');
        });
    };
    const onProfileUpdated = (event: Event) => {
      const profile = (event as CustomEvent<{ theme_preference: ThemePreference }>).detail;
      if (profile?.theme_preference) setPreference(profile.theme_preference);
    };
    loadPreference();
    window.addEventListener('expense-tracker:auth-changed', loadPreference);
    window.addEventListener('expense-tracker:profile-updated', onProfileUpdated);
    return () => {
      requestVersion += 1;
      window.removeEventListener('expense-tracker:auth-changed', loadPreference);
      window.removeEventListener('expense-tracker:profile-updated', onProfileUpdated);
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolvedTheme = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
      document.documentElement.dataset.theme = resolvedTheme;
      document.documentElement.dataset.themePreference = preference;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [preference]);

  const savePreference = useCallback(async (nextPreference: ThemePreference) => {
    const previousPreference = preference;
    setPreference(nextPreference);
    try {
      const profile = await updateTheme(nextPreference);
      setPreference(profile.theme_preference);
      window.dispatchEvent(new CustomEvent('expense-tracker:profile-updated', { detail: profile }));
    } catch (error) {
      setPreference(previousPreference);
      throw error;
    }
  }, [preference]);

  const value = useMemo(() => ({ preference, savePreference }), [preference, savePreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemePreference(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemePreference must be used within ThemeProvider');
  return context;
}
