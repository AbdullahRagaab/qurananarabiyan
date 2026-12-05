import { useEffect, useState } from 'react';

const KEY = 'qa-theme';

function currentTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch (e) { /* ignore */ }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#0d1511' : '#14532d');
}

export default function ThemeToggle({ inline = false }) {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => { applyTheme(theme); }, [theme]);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (e) { /* ignore */ }
    setTheme(next);
  };
  return (
    <button
      type="button"
      className={inline ? 'theme-toggle inline' : 'theme-toggle'}
      onClick={toggle}
      aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
      title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
    >
      {theme === 'dark' ? '☀️' : '🌙'}
    </button>
  );
}
