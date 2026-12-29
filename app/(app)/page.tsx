import { Before } from '@/components/Before';
import { WeekView } from '@/components/WeekView';
import { lastBefore } from '@/lib/insights';
import { pageData } from '@/lib/server';
import { addWeeks, weekIdOf } from '@/lib/week';

export const metadata = { title: 'This week' };

export default async function ThisWeek() {
  const { user, checkins } = await pageData();
  const now = new Date();
  const week = weekIdOf(now);
  const mine = checkins[user];
  const checkIn = mine.find((c) => c.weekId === week);
  const effort = lastBefore(mine, week)?.focus ?? [];
  if (checkIn) return <WeekView checkIn={checkIn} owner={user} user={user} current={week} effort={effort} />;

  const last = addWeeks(week, -1);
  // Three days before a Monday, Tuesday or Wednesday is still last week.
  const early = weekIdOf(new Date(now.getTime() - 3 * 86_400_000)) !== week;
  const lastEmpty = !mine.some((c) => c.weekId === last);
  return <Before user={user} week={week} lastWeek={last} offerLast={early && lastEmpty} effort={effort} />;
}
