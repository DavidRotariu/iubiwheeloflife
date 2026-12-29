// Client components may import types from here, never values, so zod stays out of the browser.
import { z } from 'zod';
import { AREAS, type AreaId } from './wheel.ts';
import type { FocusArea } from './areas.ts';
import { mondayOf } from './week.ts';

const areaIds = AREAS.map((a) => a.id) as [AreaId, ...AreaId[]];
const area = z.enum(areaIds);
const focusArea = z.enum([...areaIds, 'joy'] as [FocusArea, ...FocusArea[]]);
const user = z.enum(['david', 'ioana']);
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const rating = z.object({ score: z.int().min(1).max(10), note: text(0, 500) });
const outcome = z.enum(['done', 'partly', 'not_done']);
const weekId = z.string().refine((w) => mondayOf(w) !== null, 'Not a real week');

const focusInput = z.object({ id: z.uuid(), area: focusArea, action: text(1, 200) });
const focusItem = focusInput.extend({ outcome: outcome.nullable(), outcomeNote: text(0, 300) });

export const checkInSchema = z.object({
  weekId,
  feeling: rating,
  areas: z.record(area, rating),
  /** Null for check-ins from before Joy was added. */
  joy: rating.nullable().default(null),
  focus: z.array(focusItem).max(2),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const distinct = (values: string[]) => new Set(values).size === values.length;

export const checkInInput = z.object({
  feeling: rating,
  areas: z.record(area, rating),
  joy: rating,
  focus: z
    .array(focusInput)
    .max(2)
    .refine((f) => distinct(f.map((i) => i.id)) && distinct(f.map((i) => i.area)), 'Choose two different areas'),
  previousFocus: z
    .object({
      weekId,
      outcomes: z.array(z.object({ id: z.uuid(), outcome, outcomeNote: text(0, 300) })).max(2),
    })
    .optional(),
});

const goalFields = z.object({ title: text(1, 120), area: focusArea.nullable(), why: text(0, 300) });
export const goalInput = goalFields;
export const goalPatch = goalFields.extend({ status: z.enum(['active', 'done', 'let_go']) }).partial();
export const goalSchema = goalFields.extend({
  id: z.uuid(),
  status: z.enum(['active', 'done', 'let_go']),
  createdBy: user,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type CheckIn = z.infer<typeof checkInSchema>;
export type CheckInInput = z.infer<typeof checkInInput>;
export type FocusItem = z.infer<typeof focusItem>;
export type SharedGoal = z.infer<typeof goalSchema>;
/** Everything the app shows. Check-ins are sorted from oldest to newest. */
export type AppData = { user: UserId; checkins: Record<UserId, CheckIn[]>; goals: SharedGoal[] };
type UserId = z.infer<typeof user>;
