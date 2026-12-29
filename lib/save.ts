import type { CheckIn, CheckInInput } from './schema.ts';

export class BadRequest extends Error {}

/** The hash fields to write for one save: this week and, if its efforts were reviewed, an earlier one. */
export function entriesToSave(
  weekId: string,
  input: CheckInInput,
  existing: CheckIn | null,
  reviewed: CheckIn | null,
  now: string,
): Record<string, CheckIn> {
  const saved: CheckIn = {
    weekId,
    feeling: input.feeling,
    areas: input.areas,
    joy: input.joy,
    focus: input.focus.map((item) => {
      const old = existing?.focus.find((f) => f.id === item.id);
      return { ...item, outcome: old?.outcome ?? null, outcomeNote: old?.outcomeNote ?? '' };
    }),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const previous = input.previousFocus;
  if (!previous) return { [weekId]: saved };

  if (previous.weekId >= weekId) throw new BadRequest('The reviewed week must be earlier');
  if (!reviewed) throw new BadRequest('The reviewed week has no check-in');
  if (previous.outcomes.some((o) => !reviewed.focus.some((f) => f.id === o.id)))
    throw new BadRequest('Unknown effort');
  return {
    [weekId]: saved,
    [previous.weekId]: {
      ...reviewed,
      focus: reviewed.focus.map((f) => ({ ...f, ...previous.outcomes.find((o) => o.id === f.id) })),
      updatedAt: now,
    },
  };
}
