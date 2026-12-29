'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { clearDraft } from '@/lib/browser';
import { GROUPS } from '@/lib/insights';
import type { CheckIn, FocusItem } from '@/lib/schema';
import type { UserId } from '@/lib/session';
import { NAMES, weekName, weekRange } from '@/lib/text';
import { AREAS } from '@/lib/wheel';
import { EffortList } from './EffortList';
import { DeleteDialog, Hi } from './ui';
import { WheelAndJoy, type Scores } from './Wheel';

export const scoresOf = (checkIn: CheckIn): Scores =>
  Object.fromEntries(AREAS.map((a) => [a.id, checkIn.areas[a.id].score]));

/** One saved check-in, mine or my partner's. `effort` is what was chosen for this week the time before. */
export function WeekView({ checkIn, owner, user, current, effort }: {
  checkIn: CheckIn; owner: UserId; user: UserId; current: string; effort: FocusItem[];
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const mine = owner === user;
  const { weekId, feeling, areas, joy, focus } = checkIn;
  const isCurrent = weekId === current;
  const noted = GROUPS.map((g) => ({ ...g, areas: AREAS.filter((a) => a.group === g.id && areas[a.id].note) })).filter((g) => g.areas.length);

  return (
    <div className="flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
      <div className="md:sticky md:top-8 md:w-[56%] md:shrink-0">
        <WheelAndJoy grow scores={scoresOf(checkIn)} name={`${NAMES[owner]}, ${weekRange(weekId)}`} width="min(31rem, 100dvh - 6rem)" joy={{ score: joy?.score ?? null }} arrive="joy-lands" />
        {!joy && <p className="mt-2 text-center text-muted">No Joy score that week</p>}
      </div>
      <div className="min-w-0 flex-1 space-y-7 md:pt-8">
        <header>
          <p className="mb-2 text-muted">{mine ? '' : `${NAMES[owner]} · `}{weekRange(weekId)}</p>
          <h1 className="text-4xl md:text-5xl">
            {isCurrent ? <>{mine ? 'Your' : `${NAMES[owner]}’s`} <Hi>week</Hi></> : weekName(weekId, current) === 'Last week' ? <>Last <Hi>week</Hi></> : <>A week in <Hi>review</Hi></>}
          </h1>
        </header>
        <section className="border-t border-rule pt-5">
          <h2 className="text-xl">Overall feeling: {feeling.score} of 10</h2>
          {feeling.note && <p className="mt-1 whitespace-pre-line wrap-anywhere">{feeling.note}</p>}
        </section>
        {effort.length > 0 && <EffortList title={isCurrent ? 'This week’s effort' : 'The effort for this week'} items={effort} />}
        {focus.length > 0 && <EffortList title={isCurrent ? 'Chosen for next week' : 'Chosen for the week after'} items={focus} />}
        {noted.map((g) => (
          <section key={g.id} className="border-t border-rule pt-5">
            <h2 className="mb-3 text-xl">{g.label}</h2>
            <dl className="space-y-3">
              {g.areas.map((a) => (
                <div key={a.id}>
                  <dt className="font-semibold">{a.label}, {areas[a.id].score}</dt>
                  <dd className="whitespace-pre-line wrap-anywhere">{areas[a.id].note}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {joy?.note && (
          <section className="border-t border-rule pt-5">
            <h2 className="mb-3 text-xl">Joy, {joy.score}</h2>
            <p className="whitespace-pre-line wrap-anywhere">{joy.note}</p>
          </section>
        )}
        {mine && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-rule pt-6">
            <Link href={`/check-in/${weekId}`} className="btn">Edit</Link>
            <button type="button" className="btn-text" onClick={() => setDeleting(true)}>Delete this check-in</button>
          </div>
        )}
      </div>
      {deleting && (
        <DeleteDialog
          title="Delete this check-in?"
          text={`Your scores, notes and chosen effort for ${weekRange(weekId)} will be gone for good.`}
          url={`/api/checkins/${weekId}`}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            clearDraft(user, weekId);
            router.replace(isCurrent ? '/' : '/progress');
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
