import { notFound } from 'next/navigation';
import { WeekView } from '@/components/WeekView';
import { lastBefore } from '@/lib/insights';
import { pageData } from '@/lib/server';
import { weekIdOf } from '@/lib/week';

export const metadata = { title: 'A week' };

export default async function Week({ params }: PageProps<'/week/[user]/[weekId]'>) {
  const { user, checkins } = await pageData();
  const { user: owner, weekId } = await params;
  if (owner !== 'david' && owner !== 'ioana') notFound();
  const checkIn = checkins[owner].find((c) => c.weekId === weekId);
  if (!checkIn) notFound();
  const effort = lastBefore(checkins[owner], weekId)?.focus ?? [];
  return <WeekView checkIn={checkIn} owner={owner} user={user} current={weekIdOf()} effort={effort} />;
}
