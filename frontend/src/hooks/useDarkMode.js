import { useState, useEffect } from 'react';

/**
 * useDarkMode  –  Manages dark/light theme.
 * Reads localStorage; falls back to prefers-color-scheme.
 * Applies data-theme="dark"|"light" to <html>.
 */
export function useDarkMode() {
  function getInitial() {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch { /* ignore */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  const [theme, setTheme] = useState(getInitial);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('theme', theme); } catch { /* ignore */ }
  }, [theme]);

  function toggle() {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }

  return { theme, toggle, isDark: theme === 'dark' };
}
