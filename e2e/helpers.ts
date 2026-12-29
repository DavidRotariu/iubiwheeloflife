import { execFileSync } from 'node:child_process';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { keys } from '../lib/keys';
import type { AppData, CheckIn } from '../lib/schema';
import type { UserId } from '../lib/session';
import { addWeeks, weekIdOf } from '../lib/week';
import { AREAS } from '../lib/wheel';

/** Every worker has an app and a database of its own, so that tests can run side by side. */
export const test = base.extend({
  baseURL: async ({}, provide, info) => provide(`http://localhost:${4100 + info.parallelIndex * 10}`),
});

export const PINS = { david: '1111', ioana: '2222' };
export const thisWeek = weekIdOf();
export const weeksAgo = (n: number) => addWeeks(thisWeek, -n);
const origin = (page: Page) => new URL(page.url() === 'about:blank' ? start(page) : page.url()).origin;
const start = (page: Page) => (page.context() as unknown as { _options: { baseURL: string } })._options.baseURL;
const database = (page: Page) => origin(page).replace(/\d+$/, (port) => String(Number(port) + 1)).replace('localhost', '127.0.0.1');

export const reset = (page: Page) => page.request.post(`${database(page)}/reset`);

/** The real seed script, pointed at this project's stand-in. */
export const seed = (page: Page) =>
  execFileSync(process.execPath, ['scripts/seed.ts'], { env: { ...process.env, VERCEL_ENV: '', KV_REST_API_URL: database(page), KV_REST_API_TOKEN: 'test' } });

export function checkIn(weekId: string, score: number, joy: number | null): CheckIn {
  const at = '2026-01-01T00:00:00.000Z';
  return {
    weekId, feeling: { score, note: '' }, joy: joy === null ? null : { score: joy, note: '' }, focus: [], createdAt: at, updatedAt: at,
    areas: Object.fromEntries(AREAS.map((a) => [a.id, { score, note: '' }])) as CheckIn['areas'],
  };
}
/** Writes straight to the stand-in, for check-ins as an older version of the app saved them. */
export async function store(page: Page, user: UserId, entry: CheckIn) {
  const old: Partial<CheckIn> = { ...entry };
  if (!entry.joy) delete old.joy;
  const reply = await page.request.post(database(page), { data: ['HSET', keys.checkins(user), entry.weekId, JSON.stringify(old)] });
  expect(reply.ok()).toBe(true);
}
export const data = async (page: Page): Promise<AppData> => (await page.request.get('/api/data')).json();

/** Logs in through the API. The login screen has its own tests. */
export async function logIn(page: Page, user: UserId) {
  const reply = await page.request.post('/api/login', { data: { pin: PINS[user] }, headers: { origin: origin(page) } });
  expect(reply.ok()).toBe(true);
}

/** A finger where the project has touch, and a mouse where it has not. */
export async function press(target: Locator) {
  const touch = await target.page().evaluate(() => navigator.maxTouchPoints > 0);
  await (touch ? target.tap() : target.click());
}
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
export const score = (page: Page, n: number) => press(page.locator('.score', { hasText: new RegExp(`^${n}$`) }));
export const question = (page: Page, text: string | RegExp) => expect(page.getByRole('heading', { level: 1 })).toHaveText(text);
export const next = (page: Page) => press(button(page, 'Next'));

export const AREA_SCORES = [4, 8, 8, 8, 7, 5, 5, 7, 8];
/** Overall feeling and the nine areas, up to and including the finished wheel. */
export async function fillWheel(page: Page) {
  await question(page, /feeling overall/);
  await score(page, 7);
  await next(page);
  for (const [i, area] of AREAS.entries()) {
    await expect(page.getByRole('group', { name: `${area.label}, from 1 to 10` })).toBeVisible();
    await score(page, AREA_SCORES[i]);
    await next(page);
  }
  await question(page, 'That’s the wheel. One slice left.');
}

/** Sample data in which last week's effort still has to be looked back on. */
export async function seedWithReview(page: Page, user: UserId) {
  seed(page);
  const focus = [{ id: crypto.randomUUID(), area: 'joy' as const, action: 'Play tennis on Saturday, just for fun', outcome: null, outcomeNote: '' }];
  await store(page, user, { ...checkIn(weeksAgo(1), 6, 8), focus });
}

/** Opens a check-in at any step, with a draft like the app writes itself. */
export async function openAt(page: Page, user: UserId, step: string, joy: number | null = 8, week = thisWeek) {
  const { feeling, areas } = checkIn(week, 6, null);
  const scored = Object.fromEntries(Object.keys(areas).map((id, i) => [id, { score: AREA_SCORES[i], note: '' }]));
  const draft = { step, feeling, areas: scored, joy: { score: joy, note: '' }, focus: [], review: {} };
  await page.goto('/api/data');
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`our-wheel.draft.${user}.${week}`, JSON.stringify(draft)]);
  await page.goto(`/check-in/${week}?continue=1`);
}
