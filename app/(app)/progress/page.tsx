import { Progress } from '@/components/Progress';
import { pageData } from '@/lib/server';
import { weekIdOf } from '@/lib/week';

export const metadata = { title: 'Progress' };

export default async function Page() {
  return <Progress data={await pageData()} current={weekIdOf()} />;
}
