import type { UserId } from './session';
import { ALL_AREAS, type FocusArea } from './areas';
import { addWeeks, mondayOf } from './week';

export const NAMES: Record<UserId, string> = { david: 'David', ioana: 'Ioana' };
export const partnerOf = (user: UserId): UserId => (user === 'david' ? 'ioana' : 'david');
export const areaLabel = (id: FocusArea) => ALL_AREAS.find((a) => a.id === id)!.label;

/** The question, split so that its key words can be highlighted. */
export const QUESTIONS: Record<FocusArea, [string, string]> = {
  friends: ['How satisfied are you with', 'your friendships'],
  family: ['How satisfied are you with', 'your family relationships'],
  romantic: ['How satisfied are you with', 'our relationship'],
  heart: ['How satisfied are you with', 'your emotional health'],
  mind: ['How satisfied are you with', 'your mental clarity and focus'],
  body: ['How satisfied are you with', 'your physical health and energy'],
  growth: ['How satisfied are you with', 'how much you are learning'],
  money: ['How satisfied are you with', 'your finances'],
  mission: ['How satisfied are you with', 'the meaning in your work'],
  joy: ['How satisfied are you with', 'the joy in your life'],
};

export const OUTCOMES = { done: 'Done', partly: 'Partly', not_done: 'Not this time' } as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDate = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
export const weekStart = (weekId: string) => shortDate(mondayOf(weekId)!);

/** For example "21 – 27 Dec 2026". */
export function weekRange(weekId: string): string {
  const from = mondayOf(weekId)!;
  const to = new Date(from.getTime() + 6 * 86_400_000);
  const start = from.getUTCMonth() === to.getUTCMonth() ? String(from.getUTCDate()) : shortDate(from);
  return `${start} – ${shortDate(to)} ${to.getUTCFullYear()}`;
}

export function weekName(weekId: string, current: string): string {
  if (weekId === current) return 'This week';
  return weekId === addWeeks(current, -1) ? 'Last week' : weekRange(weekId);
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : 'same');
