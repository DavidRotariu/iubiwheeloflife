// Proves that the real database works, with one temporary key and one temporary hash: npm run check:redis
import { Redis } from '@upstash/redis';
import { DEV_PREFIX, keys, prefix } from '../lib/keys.ts';

if (prefix() !== DEV_PREFIX) {
  console.error('Refusing to run: this check may only use the development prefix.');
  process.exit(1);
}
const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
if (!url || !token) {
  console.error('KV_REST_API_URL and KV_REST_API_TOKEN are missing. Put them in .env.local.');
  process.exit(1);
}
const redis = new Redis({ url, token });
const id = crypto.randomUUID();
const key = keys.healthcheck(id);
const hash = keys.healthcheck(`${id}:hash`);
const expect = (what: string, ok: boolean) => {
  if (!ok) throw new Error(`${what} did not work`);
  console.log(`ok  ${what}`);
};

try {
  // Both expire by themselves, in case this is interrupted before it can clean up.
  await redis.multi().set(key, { text: 'ăâîșț' }, { ex: 60 }).hset(hash, { field: { n: 1 } }).expire(hash, 60).exec();
  expect('write and read a key', (await redis.get<{ text: string }>(key))?.text === 'ăâîșț');
  expect('write and read a hash field', (await redis.hget<{ n: number }>(hash, 'field'))?.n === 1);
  await redis.expire(key, 1);
  await new Promise((resolve) => setTimeout(resolve, 1600));
  expect('expire a key', (await redis.get(key)) === null);
  expect('delete a hash field', (await redis.hdel(hash, 'field')) === 1);
} catch (e) {
  console.error(`FAILED: ${(e as Error).name === 'Error' ? (e as Error).message : 'the database could not be reached'}`);
  process.exitCode = 1;
} finally {
  await redis.del(key, hash).catch(() => console.error('Could not clean up. Both keys expire within a minute.'));
}
