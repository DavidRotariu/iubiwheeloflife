'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { send } from '@/lib/browser';
import type { UserId } from '@/lib/session';
import { NAMES } from '@/lib/text';
import { AREAS } from '@/lib/wheel';
import { Alert, Hi } from './ui';
import { Wheel, type Scores } from './Wheel';

const FULL: Scores = Object.fromEntries(AREAS.map((a) => [a.id, 10]));

export function Login() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [user, setUser] = useState<UserId | null>(null);

  async function open(e: FormEvent) {
    e.preventDefault();
    if (!pin || busy) return;
    setBusy(true);
    setError('');
    const { ok, status, data } = await send('POST', '/api/login', { pin });
    if (ok && data.user) {
      setUser(data.user);
      setTimeout(() => router.replace('/'), 1700);
      return;
    }
    setBusy(false);
    setPin('');
    if (status === 0) setError('There is no connection. Check your internet and try again.');
    else if (status === 429) {
      const minutes = Math.ceil((data.retryAfter ?? 900) / 60);
      setError(`Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
    } else setError(data.error ?? 'Something went wrong. Try again in a moment.');
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col items-center justify-center gap-6 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:flex-row md:gap-16">
      <Wheel scores={user ? FULL : {}} numbers={false} name="Our wheel" className="w-full max-w-[min(23rem,46dvh)] shrink-0 md:w-[48%] md:max-w-[29rem]" />
      <div className="w-full max-w-sm">
        {user ? (
          <h1 role="status" className="text-center text-5xl md:text-left md:text-6xl">Hello, <Hi>{NAMES[user]}</Hi></h1>
        ) : (
          <form onSubmit={open} className="space-y-5">
            <h1 className="text-center text-[2.6rem] md:text-left md:text-6xl">How are <Hi>we</Hi> doing?</h1>
            <div>
              <label htmlFor="pin" className="mb-1.5 block font-medium">Your PIN</label>
              <input
                id="pin" type="password" inputMode="numeric" autoComplete="current-password" maxLength={12} required
                className="field text-xl tracking-[0.3em]" value={pin} onChange={(e) => setPin(e.target.value)}
              />
            </div>
            <Alert>{error}</Alert>
            <button className="btn w-full" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button>
          </form>
        )}
      </div>
    </main>
  );
}
