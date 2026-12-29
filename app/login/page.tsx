import { redirect } from 'next/navigation';
import { Login } from '@/components/Login';
import { currentUser } from '@/lib/server';
import { isEditableWeek } from '@/lib/week';

export const metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  if (await currentUser()) redirect('/');
  // After a session ended in the middle of a check-in, logging in leads back to it.
  const { week } = await searchParams;
  return <Login week={typeof week === 'string' && isEditableWeek(week) ? week : null} />;
}
