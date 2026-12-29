import { redirect } from 'next/navigation';
import { Nav } from '@/components/Nav';
import { currentUser } from '@/lib/server';

export default async function AppLayout({ children }: LayoutProps<'/'>) {
  const user = await currentUser();
  if (!user) redirect('/login');
  return (
    <>
      <Nav user={user} />
      <main className="mx-auto max-w-5xl px-safe pt-2 pb-[calc(env(safe-area-inset-bottom)+7rem)] md:pt-8 md:pb-24">{children}</main>
    </>
  );
}
