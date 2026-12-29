'use client';

import { useState } from 'react';
import { ratingOf, type FocusArea } from '@/lib/areas';
import { compareCouple } from '@/lib/insights';
import type { AppData } from '@/lib/schema';
import type { UserId } from '@/lib/session';
import { areaLabel, NAMES, partnerOf, weekName, weekRange } from '@/lib/text';
import { addWeeks } from '@/lib/week';
import { Goals } from './Goals';
import { Hi } from './ui';
import { scoresOf } from './WeekView';
import { WheelAndJoy } from './Wheel';

export function Us({ data, current }: { data: AppData; current: string }) {
  const people: UserId[] = [data.user, partnerOf(data.user)];
  const used = [...data.checkins.david, ...data.checkins.ioana].map((c) => c.weekId).sort();
  const [week, setWeek] = useState(used.at(-1) ?? current);
  const [mine, theirs] = people.map((p) => data.checkins[p].find((c) => c.weekId === week));
  const both = mine && theirs ? compareCouple(mine, theirs) : null;
  const step = (n: number, label: string, path: string, disabled: boolean) => (
    <button type="button" className="grid size-12 place-items-center rounded-full disabled:opacity-30" aria-label={label} disabled={disabled} onClick={() => setWeek(addWeeks(week, n))}>
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    </button>
  );
  const row = (area: FocusArea) => (
    <li key={area} className="border-b border-rule py-4 first:pt-0">
      <h3 className="mb-2 flex items-center gap-2.5 text-lg">
        <span className="size-3.5 rounded-full" style={{ background: `var(--${area})` }} aria-hidden="true" />{areaLabel(area)}
      </h3>
      <dl className="grid gap-3 sm:grid-cols-2 sm:gap-8">
        {[mine!, theirs!].map((c, i) => (
          <div key={people[i]} className="min-w-0">
            <dt className="font-semibold">{NAMES[people[i]]}, {ratingOf(c, area)?.score}</dt>
            <dd className="whitespace-pre-line wrap-anywhere">{ratingOf(c, area)?.note || <span className="text-muted">No note</span>}</dd>
          </div>
        ))}
      </dl>
    </li>
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[2.6rem] md:text-6xl">The two of <Hi>us</Hi></h1>
        <div className="-mx-3 flex items-center">
          {step(-1, 'Earlier week', 'M15 5l-7 7 7 7', week <= (used[0] ?? current))}
          <p className="min-w-44 text-center font-medium" aria-live="polite">
            {weekName(week, current)}
            {week >= addWeeks(current, -1) && <span className="block font-normal text-muted">{weekRange(week)}</span>}
          </p>
          {step(1, 'Later week', 'M9 5l7 7-7 7', week >= current)}
        </div>
      </div>

      <div className="grid gap-10 md:grid-cols-2">
        {people.map((person, i) => {
          const checkIn = [mine, theirs][i];
          return (
            <section key={person} className="text-center">
              <WheelAndJoy key={week} grow scores={checkIn ? scoresOf(checkIn) : {}} joy={{ score: checkIn?.joy?.score ?? null }} arrive="joy-lands" name={NAMES[person]} width="27rem" />
              <h2 className="mt-3 text-2xl">{NAMES[person]}</h2>
              <p>{checkIn ? `Overall feeling ${checkIn.feeling.score} of 10` : person === data.user ? 'You haven’t checked in yet' : `${NAMES[person]} hasn’t checked in yet`}</p>
              {checkIn && !checkIn.joy && <p className="text-muted">No Joy score that week</p>}
              {checkIn?.feeling.note && <p className="mx-auto mt-1 max-w-prose whitespace-pre-line wrap-anywhere text-muted">{checkIn.feeling.note}</p>}
            </section>
          );
        })}
      </div>

      {both && (
        <div className="grid gap-10 border-t border-rule pt-7 md:grid-cols-[1fr_2fr] md:gap-14">
          <section>
            <h2 className="mb-1 text-2xl md:text-3xl">Close together</h2>
            <p className="mb-4 text-muted">You both feel good about these.</p>
            {both.close.length === 0 && <p>Nothing this week.</p>}
            <ul>
              {both.close.map((area) => (
                <li key={area} className="flex items-center gap-2.5 py-1.5">
                  <span className="size-3.5 rounded-full" style={{ background: `var(--${area})` }} aria-hidden="true" />
                  <span className="font-medium">{areaLabel(area)}</span>
                  <span className="text-muted">{ratingOf(mine!, area)?.score} and {ratingOf(theirs!, area)?.score}</span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-1 text-2xl md:text-3xl">Worth talking about</h2>
            <p className="mb-4 text-muted">You see these differently, or they are low for both of you.</p>
            {both.talk.length === 0 && <p>Nothing this week.</p>}
            <ul>{both.talk.map(row)}</ul>
          </section>
        </div>
      )}
      <Goals goals={data.goals} />
    </div>
  );
}
