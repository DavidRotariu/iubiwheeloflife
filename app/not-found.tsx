import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[70dvh] max-w-md place-content-center gap-5 px-5 text-center">
      <h1 className="text-4xl">There is nothing here</h1>
      <Link href="/" className="btn">Go to this week</Link>
    </main>
  );
}
