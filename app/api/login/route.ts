import { createHmac } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { limited } from '@/lib/rate-limit';
import { authConfig, COOKIE, json, redis, sameOrigin } from '@/lib/server';
import { createSession, SESSION_SECONDS, userForPin } from '@/lib/session';

const body = z.object({ pin: z.string().max(64) });
const wrongPin = () => json({ error: "That PIN didn't work." }, 401);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: 'Wrong origin.' }, 403);
  const config = authConfig();
  if (!config) return json({ error: 'Logging in is not possible right now.' }, 503);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return wrongPin();

  // Vercel sets this header itself, so a visitor cannot fake it.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const hashedIp = createHmac('sha256', config.secret).update(`ip:${ip}`).digest('hex').slice(0, 32);
  try {
    const result = await limited(redis(), hashedIp, () => userForPin(parsed.data.pin, config));
    if ('retryAfter' in result)
      return json({ error: 'Too many attempts.', retryAfter: result.retryAfter }, 429, {
        'Retry-After': String(result.retryAfter),
      });
    if (!result.value) return wrongPin();
    (await cookies()).set(COOKIE, createSession(result.value, config), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SESSION_SECONDS,
    });
    return json({ user: result.value });
  } catch (e) {
    console.error(`[login] Refused, the database could not be reached: ${(e as Error).name}`);
    return json({ error: 'Logging in is not possible right now.' }, 503);
  }
}
