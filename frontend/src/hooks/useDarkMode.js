import { useEffect, useState } from 'react';

const THEME_STORAGE_KEY = 'theme';

const getInitialTheme = () => {
  if (typeof window === 'undefined') {
    return 'light';
  }

  const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (savedTheme === 'light' || savedTheme === 'dark') {
    return savedTheme;
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const useDarkMode = () => {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    console.log(`[useDarkMode] Applying theme: ${theme}`);

    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prevTheme) => {
        const newTheme = prevTheme === 'dark' ? 'light' : 'dark';
        console.log(`[useDarkMode] Toggling to: ${newTheme}`);
        return newTheme;
    });
  };

  return { theme, setTheme, toggleTheme };
};

export default useDarkMode;
