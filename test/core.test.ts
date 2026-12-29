import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../lib/keys';
import { entriesToSave } from '../lib/save';
import { joyScoreAt } from '../lib/joy';
import { checkInInput, checkInSchema, type CheckIn } from '../lib/schema';
import { createSession, readAuthConfig, readSession, SESSION_SECONDS, userForPin } from '../lib/session';
import { addWeeks, isEditableWeek, mondayOf, weekIdOf } from '../lib/week';
import { AREAS, areaIndexAt, polar, scoreAt, slicePath, WHEEL } from '../lib/wheel';

describe('weeks', () => {
  it('uses ISO weeks around New Year', () => {
    expect(weekIdOf(new Date('2026-12-29T12:00:00Z'))).toBe('2026-W53');
    expect(weekIdOf(new Date('2027-01-01T12:00:00Z'))).toBe('2026-W53');
    expect(weekIdOf(new Date('2027-01-04T12:00:00Z'))).toBe('2027-W01');
    expect(addWeeks('2026-W53', 1)).toBe('2027-W01');
  });
  it('rejects weeks that do not exist', () => {
    for (const id of ['2025-W53', '2026-W00', '2026-W54', '2026-53', '']) expect(mondayOf(id)).toBeNull();
  });
  it('changes week at midnight in Bucharest', () => {
    expect(weekIdOf(new Date('2027-01-03T21:30:00Z'))).toBe('2026-W53'); // Sunday 23:30
    expect(weekIdOf(new Date('2027-01-03T22:30:00Z'))).toBe('2027-W01'); // Monday 00:30
  });
  it('rejects future weeks', () => {
    const now = new Date('2026-12-29T12:00:00Z');
    expect(isEditableWeek('2026-W53', now)).toBe(true);
    expect(isEditableWeek('2020-W01', now)).toBe(true);
    expect(isEditableWeek('2027-W01', now)).toBe(false);
  });
});

describe('sessions', () => {
  const env = { DAVID_PIN: '1234', IOANA_PIN: '5678', SESSION_SECRET: 'x'.repeat(32) };
  const config = readAuthConfig(env);

  it('maps each PIN to its owner', () => {
    expect(userForPin('1234', config)).toBe('david');
    expect(userForPin('5678', config)).toBe('ioana');
    expect(userForPin('', config)).toBeNull();
    expect(userForPin('0000', config)).toBeNull();
  });
  it('rejects changed, expired and malformed cookies', () => {
    const now = Date.now();
    const token = createSession('david', config, now);
    expect(readSession(token, config, now)).toBe('david');
    expect(readSession(token.replace('david', 'ioana'), config, now)).toBeNull();
    expect(readSession(token, { ...config, secret: 'y'.repeat(32) }, now)).toBeNull();
    expect(readSession(token, config, now + SESSION_SECONDS * 1000 + 1000)).toBeNull();
    for (const bad of [undefined, '', 'a.b', 'a.b.c', `${token}.x`, 'david.9999999999.'])
      expect(readSession(bad, config, now)).toBeNull();
  });
  it('rejects bad configuration', () => {
    for (const bad of [
      { DAVID_PIN: undefined }, { DAVID_PIN: '' }, { IOANA_PIN: '123' }, { IOANA_PIN: '12a4' },
      { IOANA_PIN: '1'.repeat(13) }, { IOANA_PIN: '1234' }, { SESSION_SECRET: undefined }, { SESSION_SECRET: 'short' },
    ]) expect(() => readAuthConfig({ ...env, ...bad })).toThrow();
  });
});

describe('wheel', () => {
  it('finds the slice in the middle of each area', () => {
    AREAS.forEach((_, i) => expect(areaIndexAt(...polar(120, (i + 0.5) * 40))).toBe(i));
  });
  it('gives whole scores from 1 to 10 only', () => {
    for (let r = 0; r <= 400; r += 0.5) {
      const score = scoreAt(...polar(r, 77));
      expect(Number.isInteger(score) && score >= 1 && score <= 10).toBe(true);
    }
    expect(scoreAt(...polar(WHEEL.plate * 0.7, 200))).toBe(7);
  });
});

describe('Joy', () => {
  it('leaves the nine slices exactly as they were', () => {
    const paths = AREAS.flatMap((_, i) => [1, 4, 7.3, 10].map((s) => slicePath(i, s))).join('|');
    // Taken from the code before slicePath had a seed argument.
    expect(createHash('sha256').update(paths).digest('hex')).toBe('fcee6249265a3a086a3dfefc98621f248305f39f557d0bf271d8252f2891848d');
  });
  it('scores a drag by its distance from the tip', () => {
    for (let score = 1; score <= 10; score++) expect(joyScoreAt(...polar((score / 10) * WHEEL.plate, 180))).toBe(score);
    expect(joyScoreAt(WHEEL.c, WHEEL.c)).toBe(1);
    expect(joyScoreAt(WHEEL.c, 900)).toBe(10);
  });
});

describe('keys', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('uses the real prefix in production only', () => {
    for (const env of ['', 'preview', 'development']) {
      vi.stubEnv('VERCEL_ENV', env);
      expect(keys.goals()).toBe('wol:dev:goals');
    }
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(keys.checkins('ioana')).toBe('wol:checkins:ioana');
  });
});

describe('saving', () => {
  const id = '3f1c2a7e-1111-4222-8333-444455556666';
  const rating = { score: 5, note: '' };
  const areas = Object.fromEntries(AREAS.map((a) => [a.id, rating])) as CheckIn['areas'];
  const old: CheckIn = {
    weekId: '2026-W50', feeling: rating, areas, joy: null, createdAt: 'then', updatedAt: 'then',
    focus: [{ id, area: 'body', action: 'Run', outcome: 'done', outcomeNote: 'Nice' }],
  };
  const input = { feeling: rating, areas, joy: rating, focus: [{ id, area: 'body' as const, action: 'Run twice' }] };

  it('keeps createdAt and an effort’s outcome when editing', () => {
    const saved = entriesToSave('2026-W50', input, old, null, 'now')['2026-W50'];
    expect(saved).toMatchObject({ createdAt: 'then', updatedAt: 'now' });
    expect(saved.focus[0]).toMatchObject({ action: 'Run twice', outcome: 'done', outcomeNote: 'Nice' });
  });
  it('writes the reviewed week together with this one', () => {
    const outcomes = [{ id, outcome: 'partly' as const, outcomeNote: '' }];
    const next = { ...input, focus: [], previousFocus: { weekId: '2026-W50', outcomes } };
    const saved = entriesToSave('2026-W52', next, null, old, 'now');
    expect(Object.keys(saved)).toEqual(['2026-W52', '2026-W50']);
    expect(saved['2026-W50'].focus[0]).toMatchObject({ action: 'Run', outcome: 'partly' });
    expect(() => entriesToSave('2026-W50', next, null, old, 'now')).toThrow();
    expect(() => entriesToSave('2026-W52', next, null, null, 'now')).toThrow();
    expect(() => entriesToSave('2026-W52', next, null, { ...old, focus: [] }, 'now')).toThrow();
  });
  it('reads an old check-in without Joy, but does not save a new one without it', () => {
    const before = { ...old, joy: undefined };
    expect(checkInSchema.parse(before).joy).toBeNull();
    expect(entriesToSave('2026-W50', input, checkInSchema.parse(before), null, 'now')['2026-W50'].joy).toEqual(rating);
    for (const joy of [undefined, null, ...[0, 11, 5.5, '7', null].map((score) => ({ score, note: '' }))])
      expect(checkInInput.safeParse({ ...input, joy }).success).toBe(false);
    expect(checkInInput.safeParse({ ...input, focus: [{ id, area: 'joy', action: 'Dance' }] }).success).toBe(true);
    expect(checkInInput.safeParse({ ...input, areas: { ...areas, joy: rating } }).success).toBe(false);
  });
  it('rejects incomplete and out-of-range input', () => {
    expect(checkInInput.safeParse(input).success).toBe(true);
    const missing = Object.fromEntries(Object.entries(areas).filter(([id]) => id !== 'mind'));
    for (const bad of [
      { areas: missing }, { feeling: { score: 11, note: '' } }, { feeling: { score: 5.5, note: '' } },
      { feeling: { score: 5, note: 'x'.repeat(501) } }, { focus: [input.focus[0], input.focus[0]] },
    ]) expect(checkInInput.safeParse({ ...input, ...bad }).success).toBe(false);
  });
});
