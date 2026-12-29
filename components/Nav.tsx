'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearAllDrafts, problem, send } from '@/lib/browser';
import type { UserId } from '@/lib/session';
import { NAMES } from '@/lib/text';
import { THEME_KEY, type Theme } from '@/lib/theme';
import { Alert, Choice } from './ui';

const TABS = [
  { href: '/', label: 'This week', icon: <><circle cx="12" cy="12" r="9" /><path d="M12 3v9l7.8 4.5M12 12l-7.8 4.5" /></> },
  { href: '/progress', label: 'Progress', icon: <path d="M3 17.5 9 11l4 3.5L21 6" /> },
  { href: '/us', label: 'Us', icon: <><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></> },
];
const THEMES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']] as const;

function ThemeChoice() {
  const [theme, setTheme] = useState<Theme>(() => {
    try { return (localStorage.getItem(THEME_KEY) as Theme) ?? 'system'; } catch { return 'system'; }
  });
  function choose(next: Theme) {
    setTheme(next);
    try {
      if (next === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {}
    dispatchEvent(new Event('wheel-theme'));
  }
  return <Choice label="Theme" options={THEMES} value={theme} onChange={choose} className="grid gap-2" />;
}

export function Nav({ user }: { user: UserId }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  // An installed app can stay open for days. Coming back brings the current week and the other's news.
  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && router.refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [router]);

  async function logOut() {
    const result = await send('POST', '/api/logout');
    if (!result.ok) return setError(problem(result));
    clearAllDrafts();
    // A full page load, so nothing personal stays in the router's memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.assign('/login');
  }

  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between px-safe pt-[max(0.75rem,env(safe-area-inset-top))]">
      <p className="serif text-xl">Our Wheel</p>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-rule bg-bg pb-[env(safe-area-inset-bottom)] md:static md:flex md:gap-2 md:border-0 md:bg-transparent md:pb-0"
      >
        {TABS.map(({ href, label, icon }) => {
          const active = path === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-base md:min-h-11 md:flex-row md:px-4 ${active ? 'font-bold' : 'text-muted hover:text-ink'}`}
            >
              <svg viewBox="0 0 24 24" className="size-6 md:hidden" fill="none" stroke="currentColor" strokeWidth={active ? 2.4 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
              <span className={active ? 'underline decoration-2 underline-offset-[0.35em]' : ''}>{label}</span>
            </Link>
          );
        })}
      </nav>
      <button
        type="button"
        popoverTarget="account"
        aria-label={`${NAMES[user]}: theme and log out`}
        className="serif grid size-11 place-items-center rounded-full bg-ink text-lg text-bg"
      >
        {NAMES[user][0]}
      </button>
      <div id="account" popover="auto" className="menu" onToggle={(e) => setOpen(e.newState === 'open')}>
        <p className="mb-2 font-semibold">Theme</p>
        {open && <ThemeChoice />}
        <hr className="my-4 border-rule" />
        <Alert>{error}</Alert>
        <button type="button" className="btn-text" onClick={logOut}>Log out</button>
      </div>
    </header>
  );
}
