'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ALL_AREAS, ratingOf, type FocusArea } from '@/lib/areas';
import { GROUPS, groupAverage, observations, valuesFor, weeksIn, type Range } from '@/lib/insights';
import type { AppData, CheckIn } from '@/lib/schema';
import { areaLabel, NAMES, OUTCOMES, partnerOf, signed, weekName, weekRange, weekStart } from '@/lib/text';
import { addWeeks } from '@/lib/week';
import { Lines, type Series } from './Lines';
import { Choice, Hi, Modal } from './ui';
import { scoresOf } from './WeekView';
import { JoySlice, Wheel, WheelAndJoy } from './Wheel';

const RANGES = [[4, '4 weeks'], [12, '12 weeks'], ['all', 'All']] as const;
const MARK = { work: 'square', relationships: 'circle', health: 'triangle' } as const;
const round = (n: number) => Number(n.toFixed(1));

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-t border-rule pt-7">
    <h2 className="mb-5 text-2xl md:text-3xl">{title}</h2>
    {children}
  </section>
);

export function Progress({ data, current }: { data: AppData; current: string }) {
  const [owner, setOwner] = useState(data.user);
  const mine = owner === data.user;
  const people = [[data.user, 'Me'], [partnerOf(data.user), NAMES[partnerOf(data.user)]]] as const;
  return (
    <div className="space-y-9">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="text-[2.6rem] md:text-6xl">How things <Hi>change</Hi></h1>
        <Choice label="Whose progress" options={people} value={owner} onChange={setOwner} />
      </div>
      <Person key={owner} checkIns={data.checkins[owner]} owner={owner} mine={mine} current={current} />
    </div>
  );
}

function Person({ checkIns, owner, mine, current }: { checkIns: CheckIn[]; owner: AppData['user']; mine: boolean; current: string }) {
  const [range, setRange] = useState<Range>(12);
  const [area, setArea] = useState<FocusArea | null>(null);
  const weeks = weeksIn(range, current, checkIns);
  const latest = checkIns.at(-1);
  const previous = checkIns.at(-2);
  const whose = mine ? 'your' : `${NAMES[owner]}’s`;

  if (!latest || !previous)
    return (
      <>
        <section className="border-t border-rule pt-7">
          <h2 className="mb-3 text-2xl">{latest ? 'One week in' : 'Nothing here yet'}</h2>
          <p className="max-w-prose">
            {latest
              ? 'The first wheel is saved. After one more check-in, this page starts to show what moves and what stays.'
              : mine ? 'Your first check-in takes a few minutes. After the second one, this page shows how things change.' : `${NAMES[owner]} hasn’t checked in yet.`}
          </p>
        </section>
        <AllWeeks checkIns={checkIns} owner={owner} mine={mine} current={current} />
      </>
    );

  const seen = observations(checkIns, weeks, whose);
  const trend: Series[] = [
    ...GROUPS.map((g) => ({
      label: g.label, color: `var(--line-${g.id})`, mark: MARK[g.id],
      values: valuesFor(weeks, checkIns, (c) => groupAverage(c, g.id)),
    })),
    { label: 'Joy', color: 'var(--line-joy)', mark: 'down', values: valuesFor(weeks, checkIns, (c) => c.joy?.score ?? null) },
    { label: 'Feeling', color: 'var(--ink)', mark: 'diamond', values: valuesFor(weeks, checkIns, (c) => c.feeling.score) },
  ];
  const shownWeeks = weeks.filter((_, i) => trend[0].values[i] !== null);

  return (
    <>
      <Choice label="Range" options={RANGES} value={range} onChange={setRange} />
      {seen.length > 0 && (
        <ul className="max-w-prose space-y-2 border-l-4 border-accent pl-4 text-lg">
          {seen.map((s) => <li key={s}>{s}</li>)}
        </ul>
      )}

      <section>
        <h2 className="sr-only">Trend</h2>
        <Lines weeks={weeks} series={trend} height={290} labels summary={`Scores for Work, Relationships, Health, Joy and overall feeling. ${shownWeeks.length} check-ins in ${weeks.length} weeks. The table below has every number.`} />
        <details className="mt-3">
          <summary className="btn-text">See the numbers</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left tabular-nums">
              <thead><tr className="border-b border-rule"><th className="py-2 pr-3">Week of</th>{trend.map((s) => <th key={s.label} className="py-2 pr-3">{s.label}</th>)}</tr></thead>
              <tbody>
                {weeks.map((w, i) => (
                  <tr key={w} className="border-b border-rule">
                    <th className="py-2 pr-3 font-normal whitespace-nowrap">{weekStart(w)}</th>
                    {trend.map((s) => <td key={s.label} className="py-2 pr-3">{s.values[i] === null ? '–' : round(s.values[i]!)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <Section title="Area by area">
        <ul className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-3 md:gap-x-10">
          {ALL_AREAS.map((a) => {
            const score = ratingOf(latest, a.id)?.score;
            const before = ratingOf(previous, a.id)?.score;
            return (
              <li key={a.id} className={a.id === 'joy' ? 'col-start-1 mt-4 border-t border-rule pt-4' : ''}>
                <button type="button" className="group block w-full py-2 text-left" onClick={() => setArea(a.id)}>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="serif text-lg underline decoration-transparent underline-offset-4 group-hover:decoration-ink">{a.label}</span>
                    <span><b className="text-lg">{score ?? '–'}</b>{score && before ? <span className="text-muted"> {signed(score - before)}</span> : null}</span>
                  </span>
                  <Lines small weeks={weeks} height={64} series={[{ label: a.label, color: `var(--${a.id})`, values: valuesFor(weeks, checkIns, (c) => ratingOf(c, a.id)?.score ?? null) }]} summary={`${a.label} over time. Open for every score and note.`} />
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      <Compare checkIns={checkIns} />
      <Efforts checkIns={checkIns} />
      <AllWeeks checkIns={checkIns} owner={owner} mine={mine} current={current} />

      {area && (
        <Modal title={areaLabel(area)} onClose={() => setArea(null)}>
          <AreaHistory area={area} checkIns={checkIns} current={current} />
        </Modal>
      )}
    </>
  );
}

function AreaHistory({ area, checkIns, current }: { area: FocusArea; checkIns: CheckIn[]; current: string }) {
  const weeks = weeksIn('all', current, checkIns);
  return (
    <>
      <Lines weeks={weeks} height={180} summary={`${areaLabel(area)} since the first check-in`} series={[{ label: areaLabel(area), color: `var(--${area})`, values: valuesFor(weeks, checkIns, (c) => ratingOf(c, area)?.score ?? null) }]} />
      <ul className="mt-4">
        {checkIns.toReversed().map((c) => (
          <li key={c.weekId} className="flex gap-4 border-t border-rule py-3">
            <b className="w-6 shrink-0 text-lg">{ratingOf(c, area)?.score ?? '–'}</b>
            <div className="min-w-0">
              <p className="text-muted">{weekRange(c.weekId)}</p>
              {ratingOf(c, area)?.note && <p className="whitespace-pre-line wrap-anywhere">{ratingOf(c, area)!.note}</p>}
              {!ratingOf(c, area) && <p>No Joy score that week</p>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Compare({ checkIns }: { checkIns: CheckIn[] }) {
  const [one, setOne] = useState(checkIns.at(-2)!.weekId);
  const [two, setTwo] = useState(checkIns.at(-1)!.weekId);
  const find = (id: string) => checkIns.find((c) => c.weekId === id) ?? checkIns.at(-1)!;
  const [from, to] = [find(one), find(two)].sort((a, b) => (a.weekId < b.weekId ? -1 : 1));
  const all = [
    ...ALL_AREAS.flatMap((a) => {
      const [x, y] = [ratingOf(from, a.id), ratingOf(to, a.id)];
      return x && y ? [{ label: a.label, from: x.score, to: y.score }] : [];
    }),
    { label: 'Overall feeling', from: from.feeling.score, to: to.feeling.score },
  ];
  const changed = all.filter((c) => c.from !== c.to).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
  const same = all.filter((c) => c.from === c.to).map((c) => c.label);
  const select = (label: string, value: string, set: (id: string) => void) => (
    <label className="min-w-0 flex-1">
      <span className="mb-1.5 block font-medium">{label}</span>
      <select className="field" value={value} onChange={(e) => set(e.target.value)}>
        {checkIns.toReversed().map((c) => <option key={c.weekId} value={c.weekId}>{weekRange(c.weekId)}</option>)}
      </select>
    </label>
  );
  return (
    <Section title="Compare two weeks">
      <div className="flex flex-col gap-4 sm:flex-row">
        {select('One week', one, setOne)}
        {select('Another week', two, setTwo)}
      </div>
      <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-center md:gap-14">
        <figure className="mx-auto w-full shrink-0 md:w-[56%]">
          <WheelAndJoy
            scores={scoresOf(to)} outline={scoresOf(from)} name={weekRange(to.weekId)} width="26rem"
            joy={from.joy || to.joy ? { score: to.joy?.score ?? null, outline: from.joy?.score ?? null } : undefined}
          />
          <figcaption className="mt-2 text-center text-muted">Filled: {weekRange(to.weekId)}<br />Dashed: {weekRange(from.weekId)}
            {[from, to].filter((c, i, both) => !c.joy && both.indexOf(c) === i).map((c) => <span key={c.weekId} className="block">{weekRange(c.weekId)}: No Joy score that week</span>)}
          </figcaption>
        </figure>
        <div className="flex-1">
          {changed.length === 0 && <p>Every score is the same in both weeks.</p>}
          <ul>
            {changed.map((c) => (
              <li key={c.label} className="flex items-baseline justify-between gap-4 border-b border-rule py-2">
                <span className="font-medium">{c.label}</span>
                <span className="tabular-nums">{c.from} to {c.to} <b className="ml-2 inline-block w-8 text-right">{signed(c.to - c.from)}</b></span>
              </li>
            ))}
          </ul>
          {same.length > 0 && changed.length > 0 && <p className="mt-3 text-muted">The same: {same.join(', ')}</p>}
        </div>
      </div>
    </Section>
  );
}

function Efforts({ checkIns }: { checkIns: CheckIn[] }) {
  const efforts = checkIns.flatMap((c, i) => c.focus.map((f) => ({ f, week: c, next: checkIns[i + 1] }))).reverse();
  return (
    <Section title="Efforts">
      {efforts.length === 0 && <p>No efforts chosen yet. You can pick one or two at the end of a check-in.</p>}
      <ul className="max-w-3xl">
        {efforts.map(({ f, week, next }) => {
          const before = ratingOf(week, f.area)?.score;
          const after = next && ratingOf(next, f.area)?.score;
          return (
            <li key={f.id} className="border-b border-rule py-3 first:pt-0">
              <p className="font-medium wrap-anywhere">{f.action}</p>
              <p className="text-muted">{weekRange(week.weekId)} · {f.outcome ? OUTCOMES[f.outcome] : 'Not looked back on yet'}</p>
              {f.outcomeNote && <p className="whitespace-pre-line wrap-anywhere">{f.outcomeNote}</p>}
              <p className="text-muted">
                {areaLabel(f.area)} was {before ?? 'not scored'}{after === undefined ? ' then' : after === before ? ', and the same at the next check-in' : `, and ${after} at the next check-in`}.
              </p>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function AllWeeks({ checkIns, owner, mine, current }: { checkIns: CheckIn[]; owner: string; mine: boolean; current: string }) {
  const [extra, setExtra] = useState(0);
  const first = checkIns[0]?.weekId ?? current;
  const start = addWeeks(first, -extra);
  const weeks: string[] = [];
  for (let week = current; week >= start; week = addWeeks(week, -1)) weeks.push(week);
  const byWeek = new Map(checkIns.map((c) => [c.weekId, c]));
  return (
    <Section title="All weeks">
      <ul className="grid gap-x-10 md:grid-cols-2">
        {weeks.map((week) => {
          const checkIn = byWeek.get(week);
          const text = (note: string) => (
            <span className="min-w-0 flex-1"><span className="block font-medium">{weekName(week, current)}</span><span className="block text-muted">{note}</span></span>
          );
          return (
            <li key={week} className="border-b border-rule">
              {checkIn ? (
                <Link href={`/week/${owner}/${week}`} className="flex items-center gap-4 py-2.5 hover:underline">
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Wheel mini scores={scoresOf(checkIn)} name="Wheel" className="w-16" />
                    <span className="mini-joy">{checkIn.joy && <JoySlice mini score={checkIn.joy.score} />}</span>
                  </span>
                  {text(`Feeling ${checkIn.feeling.score} of 10`)}
                </Link>
              ) : (
                <div className="flex items-center gap-4 py-2.5">
                  <Wheel mini scores={{}} name="Wheel" className="w-16 shrink-0 opacity-60 mr-[1.8rem]" />
                  {text('No check-in')}
                  {mine && <Link href={`/check-in/${week}`} className="btn-text" aria-label={`Fill in ${weekRange(week)}`}>Fill in</Link>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {mine && <button type="button" className="btn-text mt-4" onClick={() => setExtra(extra + 8)}>Show earlier weeks</button>}
    </Section>
  );
}
