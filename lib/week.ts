// file: lib/week.ts
export const TIME_ZONE = 'Europe/Bucharest';
const DAY = 86_400_000;

/** ISO week id for a calendar date held as UTC midnight. */
function idFromUtcDate(ms: number): string {
  const weekday = (new Date(ms).getUTCDay() + 6) % 7; // Monday = 0
  const thursday = ms + (3 - weekday) * DAY;
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The week that contains this moment in Bucharest, wherever the server runs. */
export function weekIdOf(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return idFromUtcDate(Date.UTC(get('year'), get('month') - 1, get('day')));
}

/** The week's Monday as UTC midnight, or null if the id is not a real week. */
export function mondayOf(weekId: string): Date | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekId);
  if (!m) return null;
  const jan4 = Date.UTC(Number(m[1]), 0, 4);
  const firstMonday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY;
  const monday = firstMonday + (Number(m[2]) - 1) * 7 * DAY;
  return idFromUtcDate(monday) === weekId ? new Date(monday) : null;
}

export function addWeeks(weekId: string, n: number): string {
  const monday = mondayOf(weekId);
  if (!monday) throw new Error('Invalid week id');
  return idFromUtcDate(monday.getTime() + n * 7 * DAY);
}

/** True for a real week that is not in the future. */
export function isEditableWeek(weekId: string, now: Date = new Date()): boolean {
  return mondayOf(weekId) !== null && weekId <= weekIdOf(now);
}
