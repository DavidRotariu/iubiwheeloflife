// The only file that may contain a Redis key. This database is shared with the habit tracker.
import type { UserId } from './session.ts';

export const DEV_PREFIX = 'wol:dev:';
export const prefix = () => (process.env.VERCEL_ENV === 'production' ? 'wol:' : DEV_PREFIX);

export const keys = {
  checkins: (user: UserId) => `${prefix()}checkins:${user}`,
  goals: () => `${prefix()}goals`,
  loginIp: (hashedIp: string) => `${prefix()}rl:login:${hashedIp}`,
  healthcheck: (id: string) => `${prefix()}healthcheck:${id}`,
  loginAll: () => `${prefix()}rl:login:all`,
};
