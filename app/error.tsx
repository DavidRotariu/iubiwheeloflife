'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <main className="mx-auto grid min-h-[70dvh] max-w-md place-content-center gap-5 px-5 text-center">
      <h1 className="text-4xl">Your wheels could not be opened</h1>
      <p>Nothing is lost. The connection to the database failed for a moment.</p>
      <button className="btn" onClick={() => startTransition(() => { router.refresh(); reset(); })}>Try again</button>
    </main>
  );
}
