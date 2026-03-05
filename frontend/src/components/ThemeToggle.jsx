import React, { useState, useEffect } from 'react';
import { Moon, Sun } from 'lucide-react';

const ThemeToggle = () => {
  // 1. Initialize directly from localStorage (or system preference if you wanted, but simplicity is key here)
  const [theme, setTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') || 'light';
    }
    return 'light';
  });

  // 2. Effect to apply the class to the HTML element
  useEffect(() => {
    const root = window.document.documentElement;

    // Remove the old class first to avoid conflicts
    root.classList.remove('light', 'dark');

    // Add the new class
    root.classList.add(theme);

    // Persist to local storage
    localStorage.setItem('theme', theme);

    console.log(`[ThemeToggle] Applied theme: ${theme}`);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prevTheme) => (prevTheme === 'dark' ? 'light' : 'dark'));
  };

  return (
    <button
      onClick={toggleTheme}
      className="relative inline-flex items-center justify-center p-2 rounded-full transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 
                       bg-slate-200 text-slate-800 hover:bg-slate-300 
                       dark:bg-slate-800 dark:text-yellow-400 dark:hover:bg-slate-700 
                       border border-slate-300 dark:border-slate-700 shadow-sm"
      aria-label="Toggle Dark Mode"
      title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      {/* Sun Icon (Visible in Dark Mode usually, but let's follow standard toggle logic) */}
      {/* If current theme is dark, show Sun (to switch to light). If light, show Moon. */}
      {theme === 'dark' ? (
        <Sun size={20} className="transition-transform duration-500 rotate-0 hover:rotate-90" />
      ) : (
        <Moon size={20} className="transition-transform duration-500 rotate-0 hover:-rotate-12" />
      )}
    </button>
  );
};

export default ThemeToggle;
