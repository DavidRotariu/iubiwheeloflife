import { notFound } from 'next/navigation';
import { CheckInFlow } from '@/components/CheckInFlow';
import { lastBefore } from '@/lib/insights';
import { pageData } from '@/lib/server';
import { isEditableWeek, weekIdOf } from '@/lib/week';

export const metadata = { title: 'Check-in' };

export default async function CheckInPage({ params, searchParams }: PageProps<'/check-in/[weekId]'>) {
  const { user, checkins } = await pageData();
  const { weekId } = await params;
  if (!isEditableWeek(weekId)) notFound();
  return (
    <CheckInFlow
      key={weekId}
      user={user}
      weekId={weekId}
      current={weekIdOf()}
      existing={checkins[user].find((c) => c.weekId === weekId) ?? null}
      earlier={lastBefore(checkins[user], weekId)}
      resume={'continue' in (await searchParams)}
    />
  );
}
