import type { Redis } from '@upstash/redis';
import { keys } from './keys.ts';

const BLOCK_SECONDS = 15 * 60;
const MAX_PER_IP = 5;
const MAX_TOTAL = 30;

/**
 * Runs `check` unless too many attempts have failed. The attempt is counted before the PIN is
 * checked and taken back on success, so parallel requests cannot slip past the limit.
 */
export async function limited<T>(
  redis: Pick<Redis, 'multi'>,
  hashedIp: string,
  check: () => T | null,
): Promise<{ value: T | null } | { retryAfter: number }> {
  const ip = keys.loginIp(hashedIp);
  const all = keys.loginAll();

  const [ipCount, ipTtl, allCount, allTtl] = await redis
    .multi().get<number>(ip).ttl(ip).get<number>(all).ttl(all)
    .exec<[number | null, number, number | null, number]>();
  const ipBlocked = Number(ipCount) >= MAX_PER_IP;
  const allBlocked = Number(allCount) >= MAX_TOTAL;
  if (ipBlocked || allBlocked) return { retryAfter: Math.max(ipBlocked ? ipTtl : 0, allBlocked ? allTtl : 0, 1) };

  const [ipNow, , allNow] = await redis
    .multi().incr(ip).expire(ip, BLOCK_SECONDS).incr(all).expire(all, BLOCK_SECONDS)
    .exec<[number, number, number, number]>();
  if (ipNow > MAX_PER_IP || allNow > MAX_TOTAL) return { retryAfter: BLOCK_SECONDS };

  const value = check();
  if (value !== null) await redis.multi().del(ip).decr(all).expire(all, BLOCK_SECONDS).exec();
  return { value };
}
