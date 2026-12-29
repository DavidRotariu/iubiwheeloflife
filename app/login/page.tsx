import { redirect } from 'next/navigation';
import { Login } from '@/components/Login';
import { currentUser } from '@/lib/server';

export const metadata = { title: 'Log in' };

export default async function LoginPage() {
  if (await currentUser()) redirect('/');
  return <Login />;
}
