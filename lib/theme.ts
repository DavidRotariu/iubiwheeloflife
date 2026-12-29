export type Theme = 'system' | 'light' | 'dark';
export const THEME_KEY = 'our-wheel.theme';

/** Runs in <head> before first paint, then follows the system and the avatar menu's "wheel-theme" event. */
export const THEME_SCRIPT = `(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  document.head.append(meta);
  const apply = () => {
    let choice = null;
    try { choice = localStorage.getItem('${THEME_KEY}'); } catch {}
    const on = choice === 'dark' || (choice !== 'light' && dark.matches);
    document.documentElement.dataset.theme = on ? 'dark' : 'light';
    // Also as the page's own background, so that nothing white shows before the styles arrive.
    meta.content = document.documentElement.style.backgroundColor = on ? '#1b1816' : '#faf8f6';
  };
  apply();
  dark.addEventListener('change', apply);
  addEventListener('wheel-theme', apply);
})()`;
