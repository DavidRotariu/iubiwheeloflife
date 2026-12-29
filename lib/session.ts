// file: lib/session.ts
// Server only. Never import this from a client component.
import { createHmac, timingSafeEqual } from 'node:crypto';

export type UserId = 'david' | 'ioana';
export const SESSION_SECONDS = 60 * 60 * 24 * 30;

type AuthConfig = { secret: string; pins: Record<UserId, string> };

export function readAuthConfig(env: Record<string, string | undefined> = process.env): AuthConfig {
  const secret = env.SESSION_SECRET ?? '';
  const pins = { david: env.DAVID_PIN ?? '', ioana: env.IOANA_PIN ?? '' };
  if (secret.length < 32) throw new Error('SESSION_SECRET must have at least 32 characters');
  if (!/^\d{4,12}$/.test(pins.david)) throw new Error('DAVID_PIN must be 4 to 12 digits');
  if (!/^\d{4,12}$/.test(pins.ioana)) throw new Error('IOANA_PIN must be 4 to 12 digits');
  if (pins.david === pins.ioana) throw new Error('The two PINs must be different');
  return { secret, pins };
}

const mac = (secret: string, purpose: string, value: string) =>
  createHmac('sha256', secret).update(`${purpose}:${value}`).digest();

/** Returns the user this PIN belongs to. Always compares against both PINs. */
export function userForPin(pin: string, { secret, pins }: AuthConfig): UserId | null {
  const given = mac(secret, 'pin', pin);
  const isDavid = timingSafeEqual(given, mac(secret, 'pin', pins.david));
  const isIoana = timingSafeEqual(given, mac(secret, 'pin', pins.ioana));
  return isDavid ? 'david' : isIoana ? 'ioana' : null;
}

export function createSession(user: UserId, { secret }: AuthConfig, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  const payload = `${user}.${expires}`;
  return `${payload}.${mac(secret, 'session', payload).toString('base64url')}`;
}

export function readSession(token: string | undefined, { secret }: AuthConfig, now = Date.now()): UserId | null {
  const parts = token?.split('.') ?? [];
  if (parts.length !== 3) return null;
  const [user, expires, signature] = parts;
  const expected = mac(secret, 'session', `${user}.${expires}`);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (!(Number(expires) > now / 1000)) return null;
  return user === 'david' || user === 'ioana' ? user : null;
}
