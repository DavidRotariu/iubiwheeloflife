import { cookies } from 'next/headers';
import { COOKIE, json, sameOrigin } from '@/lib/server';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: 'Wrong origin.' }, 403);
  (await cookies()).delete(COOKIE);
  return json({ ok: true });
}
