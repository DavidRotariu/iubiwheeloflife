'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { readDraft, send } from '@/lib/browser';
import type { UserId } from '@/lib/session';
import { NAMES } from '@/lib/text';
import { AREAS } from '@/lib/wheel';
import { Alert, Hi, useBrowser } from './ui';
import { Wheel, type Scores } from './Wheel';

const FULL: Scores = Object.fromEntries(AREAS.map((a) => [a.id, 10]));

export function Login({ week }: { week: string | null }) {
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  // Until the page is live, the browser would submit the form itself, and lose what was typed.
  const live = useBrowser(() => true, false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [user, setUser] = useState<UserId | null>(null);

  async function open(e: FormEvent) {
    e.preventDefault();
    const pin = field.current?.value;
    if (!pin || busy) return;
    setBusy(true);
    setError('');
    const { ok, status, data } = await send('POST', '/api/login', { pin });
    if (ok && data.user) {
      setUser(data.user);
      const unfinished = week && readDraft(data.user, week);
      setTimeout(() => router.replace(unfinished ? `/check-in/${week}?continue=1` : '/'), 1700);
      return;
    }
    setBusy(false);
    if (field.current) field.current.value = '';
    field.current?.focus();
    if (status === 0) setError('There is no connection. Check your internet and try again.');
    else if (status === 429) {
      const minutes = Math.ceil((data.retryAfter ?? 900) / 60);
      setError(`Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
    } else setError(data.error ?? 'Something went wrong. Try again in a moment.');
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col items-center justify-center gap-6 px-safe pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:flex-row md:gap-16">
      <Wheel scores={user ? FULL : {}} numbers={false} name="Our wheel" className="w-full max-w-[min(23rem,46dvh)] shrink-0 md:w-[48%] md:max-w-[29rem]" />
      <div className="w-full max-w-sm">
        {user ? (
          <h1 role="status" className="text-center text-5xl md:text-left md:text-6xl">Hello, <Hi>{NAMES[user]}</Hi></h1>
        ) : (
          <form method="post" onSubmit={open} className="space-y-5">
            <h1 className="text-center text-[2.6rem] md:text-left md:text-6xl">How are <Hi>we</Hi> doing?</h1>
            <div>
              <label htmlFor="pin" className="mb-1.5 block font-medium">Your PIN</label>
              <input
                ref={field} id="pin" name="pin" type="password" inputMode="numeric" autoComplete="current-password" maxLength={12} required
                className="field text-xl tracking-[0.3em]"
              />
            </div>
            <Alert>{error}</Alert>
            <button className="btn w-full" disabled={busy || !live}>{busy ? 'Opening…' : 'Open'}</button>
          </form>
        )}
      </div>
    </main>
  );
}
