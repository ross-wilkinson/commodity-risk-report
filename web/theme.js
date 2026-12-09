// Destination-aware ThemeToggle: icon and label always show where the next click takes you.
export const THEME_STORAGE_KEY = 'rw-commodity:theme';

const ICONS = {
  sun: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  moon: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  monitor: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>',
};

export function nextThemeChoice(choice, systemDark) {
  if (choice === 'system') return systemDark ? 'light' : 'dark';
  if (choice === 'dark') return systemDark ? 'system' : 'light';
  return systemDark ? 'dark' : 'system';
}

export function themeButtonMeta(choice, systemDark) {
  const next = nextThemeChoice(choice, systemDark);
  const label =
    next === 'light'
      ? 'Switch to light theme'
      : next === 'dark'
        ? 'Switch to dark theme'
        : 'Switch to system theme';
  const icon = next === 'light' ? ICONS.sun : next === 'dark' ? ICONS.moon : ICONS.monitor;
  return { next, label, icon };
}

export function initThemeToggle(buttonId = 'themeToggle') {
  const btn = document.getElementById(buttonId);
  if (!btn) return;
  const mql = window.matchMedia('(prefers-color-scheme: dark)');

  const getChoice = () => {
    try {
      const v = localStorage.getItem(THEME_STORAGE_KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  };

  const sync = () => {
    const { label, icon } = themeButtonMeta(getChoice(), mql.matches);
    btn.innerHTML = icon;
    btn.title = label;
    btn.setAttribute('aria-label', label);
  };

  btn.addEventListener('click', () => {
    const { next } = themeButtonMeta(getChoice(), mql.matches);
    if (next === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    sync();
  });

  mql.addEventListener('change', sync);
  sync();
}
