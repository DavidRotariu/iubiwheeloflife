import { ALL_AREAS, ratingOf, type FocusArea } from './areas';
import type { CheckIn } from './schema';
import { AREAS } from './wheel';
import { addWeeks } from './week';

export const GROUPS = [
  { id: 'work', label: 'Work' },
  { id: 'relationships', label: 'Relationships' },
  { id: 'health', label: 'Health' },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];
export type Range = 4 | 12 | 'all';

const inGroup = (group: GroupId) => AREAS.filter((a) => a.group === group);

export function groupAverage(checkIn: CheckIn, group: GroupId): number {
  const areas = inGroup(group);
  return areas.reduce((sum, a) => sum + checkIn.areas[a.id].score, 0) / areas.length;
}

/** Every calendar week in the range, so that weeks without a check-in stay visible as gaps. */
export function weeksIn(range: Range, current: string, checkIns: CheckIn[]): string[] {
  const first = range === 'all' ? (checkIns[0]?.weekId ?? current) : addWeeks(current, 1 - range);
  const weeks: string[] = [];
  for (let week = first; week <= current; week = addWeeks(week, 1)) weeks.push(week);
  return weeks;
}

/** One value per week, with null for a week without a check-in. */
export function valuesFor(weeks: string[], checkIns: CheckIn[], pick: (c: CheckIn) => number | null): (number | null)[] {
  const byWeek = new Map(checkIns.map((c) => [c.weekId, c]));
  return weeks.map((week) => {
    const checkIn = byWeek.get(week);
    return checkIn ? pick(checkIn) : null;
  });
}

export const lastBefore = (checkIns: CheckIn[], weekId: string) => checkIns.findLast((c) => c.weekId < weekId) ?? null;

const and = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** Up to three plain sentences. `whose` is "your" or, for example, "Ioana's". */
export function observations(checkIns: CheckIn[], weeks: string[], whose: string): string[] {
  const found: string[] = [];
  const ranged = checkIns.filter((c) => c.weekId >= weeks[0] && c.weekId <= weeks[weeks.length - 1]);
  if (ranged.length >= 2) {
    // Weeks from before Joy existed have no Joy score, so it starts from its own first one.
    const moved = ALL_AREAS.map((a) => {
      const scores = ranged.flatMap((c) => ratingOf(c, a.id)?.score ?? []);
      return { a, from: scores[0] ?? 0, to: scores.at(-1) ?? 0 };
    }).sort((x, y) => Math.abs(y.to - y.from) - Math.abs(x.to - x.from))[0];
    if (Math.abs(moved.to - moved.from) >= 2)
      found.push(`${moved.a.label} has gone ${moved.to > moved.from ? 'up' : 'down'} from ${moved.from} to ${moved.to} across these weeks.`);
  }
  const lastThree = checkIns.slice(-3);
  if (lastThree.length === 3) {
    const low = ALL_AREAS.filter((a) => lastThree.every((c) => (ratingOf(c, a.id)?.score ?? 10) <= 4)).map((a) => a.label);
    if (low.length)
      found.push(`${and(low)} ${low.length > 1 ? 'have' : 'has'} been at 4 or lower for ${whose} last three check-ins.`);
  }
  const latest = checkIns.at(-1);
  if (latest)
    for (const group of GROUPS) {
      const average = groupAverage(latest, group.id);
      const low = inGroup(group.id).find((a) => latest.areas[a.id].score <= 4);
      if (average >= 6 && low)
        found.push(`${group.label} averages ${Number(average.toFixed(1))}, while ${low.label} is at ${latest.areas[low.id].score}.`);
    }
  return found.slice(0, 3);
}

export function compareCouple(a: CheckIn, b: CheckIn): { close: FocusArea[]; talk: FocusArea[] } {
  const pick = (test: (x: number, y: number) => boolean) =>
    ALL_AREAS.filter(({ id }) => {
      const [x, y] = [ratingOf(a, id), ratingOf(b, id)];
      return x !== null && y !== null && test(x.score, y.score);
    }).map(({ id }) => id);
  return {
    close: pick((x, y) => Math.abs(x - y) <= 1 && x >= 7 && y >= 7),
    talk: pick((x, y) => Math.abs(x - y) >= 3 || (x <= 5 && y <= 5)),
  };
}
