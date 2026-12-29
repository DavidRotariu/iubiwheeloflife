// Server only. Never import this from a client component.
import { Redis } from '@upstash/redis';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ZodError, type z } from 'zod';
import { keys } from './keys';
import { BadRequest } from './save';
import { checkInSchema, goalSchema, type AppData } from './schema';
import { readAuthConfig, readSession, type UserId } from './session';

export const COOKIE = 'wol_session';

let client: Redis | undefined;
export function redis(): Redis {
  return (client ??= new Redis({ url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN }));
}

/** Null means that nobody can log in until the variables are fixed. */
export function authConfig() {
  try {
    for (const name of ['KV_REST_API_URL', 'KV_REST_API_TOKEN'])
      if (!process.env[name]) throw new Error(`${name} is missing`);
    return readAuthConfig();
  } catch (e) {
    console.error(`[config] All logins are refused: ${(e as Error).message}`);
    return null;
  }
}

export async function currentUser(): Promise<UserId | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const config = authConfig();
  return config && readSession(token, config);
}

/** One invalid entry is skipped and logged by key, so it cannot break a page. */
export function parseEntry<T>(schema: z.ZodType<T>, value: unknown, key: string, field: string): T | null {
  if (value === null || value === undefined) return null;
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  console.error(`[data] Skipped an invalid entry: ${key} ${field}`);
  return null;
}

async function loadHash<T>(key: string, schema: z.ZodType<T>): Promise<T[]> {
  const hash = (await redis().hgetall<Record<string, unknown>>(key)) ?? {};
  return Object.entries(hash)
    .map(([field, value]) => parseEntry(schema, value, key, field))
    .filter((entry) => entry !== null);
}

export async function loadData(user: UserId): Promise<AppData> {
  const [david, ioana, goals] = await Promise.all([
    loadHash(keys.checkins('david'), checkInSchema),
    loadHash(keys.checkins('ioana'), checkInSchema),
    loadHash(keys.goals(), goalSchema),
  ]);
  for (const list of [david, ioana]) list.sort((a, b) => (a.weekId < b.weekId ? -1 : 1));
  goals.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  return { user, checkins: { david, ioana }, goals };
}

/** For pages: the session check and the data in one step. */
export async function pageData(): Promise<AppData> {
  const user = await currentUser();
  if (!user) redirect('/login');
  return loadData(user);
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });

export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return !!origin && URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
}

/** Session, origin and error handling shared by every data route. */
export async function withUser(request: Request, handle: (user: UserId) => Promise<Response>): Promise<Response> {
  const user = await currentUser();
  if (!user) return json({ error: 'Please log in.' }, 401);
  if (request.method !== 'GET' && !sameOrigin(request)) return json({ error: 'Wrong origin.' }, 403);
  try {
    return await handle(user);
  } catch (e) {
    if (e instanceof ZodError || e instanceof SyntaxError || e instanceof BadRequest)
      return json({ error: 'That could not be saved. Something in it is not valid.' }, 400);
    // Only the name: Upstash puts the whole command, notes included, in its messages.
    console.error(`[api] ${request.method} failed: ${(e as Error).name}`);
    return json({ error: 'The database could not be reached.' }, 503);
  }
}
