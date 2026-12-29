import { Us } from '@/components/Us';
import { pageData } from '@/lib/server';
import { weekIdOf } from '@/lib/week';

export const metadata = { title: 'Us' };

export default async function Page() {
  return <Us data={await pageData()} current={weekIdOf()} />;
}
