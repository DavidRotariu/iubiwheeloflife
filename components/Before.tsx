'use client';

import Link from 'next/link';
import { readDraft } from '@/lib/browser';
import type { FocusItem } from '@/lib/schema';
import type { UserId } from '@/lib/session';
import { NAMES, weekRange } from '@/lib/text';
import { EffortList } from './EffortList';
import { Hi, useBrowser } from './ui';
import { Wheel } from './Wheel';

/** Before this week's check-in. */
export function Before({ user, week, lastWeek, offerLast, effort }: {
  user: UserId; week: string; lastWeek: string; offerLast: boolean; effort: FocusItem[];
}) {
  const started = useBrowser(() => readDraft(user, week) !== null, false);
  // A check-in that was left open when the week ended stays with its own week.
  const lastStarted = useBrowser(() => readDraft(user, lastWeek) !== null, false);
  return (
    <div className="flex flex-col items-center gap-6 md:min-h-[75dvh] md:flex-row md:gap-16">
      <Wheel scores={{}} name="This week" className="w-full max-w-[min(27rem,50dvh)] shrink-0 md:w-[48%] md:max-w-[31rem]" />
      <div className="w-full max-w-md space-y-6 text-center md:text-left">
        <div>
          <p className="mb-2 text-muted">{weekRange(week)}</p>
          <h1 className="text-[2.6rem] md:text-6xl">How was your <Hi>week</Hi>, {NAMES[user]}?</h1>
        </div>
        <div className="flex flex-col items-center gap-2 md:items-start">
          <Link href={`/check-in/${week}${started ? '?continue=1' : ''}`} className="btn w-full max-w-xs">
            {started ? 'Continue check-in' : 'Start check-in'}
          </Link>
          {lastStarted ? (
            <Link href={`/check-in/${lastWeek}?continue=1`} className="btn-text">Continue last week’s check-in</Link>
          ) : (
            offerLast && <Link href={`/check-in/${lastWeek}`} className="btn-text">Fill in last week</Link>
          )}
        </div>
        {effort.length > 0 && <EffortList title="This week’s effort" items={effort} />}
      </div>
    </div>
  );
}
