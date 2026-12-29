import { describe, expect, it } from 'vitest';
import { compareCouple, groupAverage, GROUPS, observations, valuesFor, weeksIn } from '../lib/insights';
import { limited } from '../lib/rate-limit';
import type { CheckIn } from '../lib/schema';
import { AREAS, type AreaId } from '../lib/wheel';

const at = (weekId: string, scores: Partial<Record<AreaId, number>> = {}, base = 6, joy: number | null = null): CheckIn => ({
  joy: joy === null ? null : { score: joy, note: '' },
  weekId, feeling: { score: 6, note: '' }, focus: [], createdAt: '', updatedAt: '',
  areas: Object.fromEntries(AREAS.map((a) => [a.id, { score: scores[a.id] ?? base, note: '' }])) as CheckIn['areas'],
});
const weeks = ['2026-W50', '2026-W51', '2026-W52', '2026-W53'];

describe('ranges', () => {
  it('keeps missing weeks as gaps, also across New Year', () => {
    expect(weeksIn(4, '2027-W01', [])).toEqual(['2026-W51', '2026-W52', '2026-W53', '2027-W01']);
    const list = [at('2026-W50'), at('2026-W53')];
    expect(weeksIn('all', '2026-W53', list)).toEqual(weeks);
    expect(valuesFor(weeks, list, (c) => groupAverage(c, 'work'))).toEqual([6, null, null, 6]);
  });
});

describe('observations', () => {
  it('reports a change of 2 but not of 1', () => {
    expect(observations([at('2026-W50'), at('2026-W53', { body: 8 })], weeks, 'your')).toEqual([
      'Body has gone up from 6 to 8 across these weeks.',
    ]);
    expect(observations([at('2026-W50'), at('2026-W53', { body: 7 })], weeks, 'your')).toEqual([]);
    expect(observations([at('2026-W40'), at('2026-W53', { body: 8 })], weeks, 'your')).toEqual([]);
  });
  it('needs three check-ins at 4 or lower, whatever weeks were missed', () => {
    const low = (w: string, friends = 4) => at(w, { friends }, 5);
    expect(observations([low('2026-W40'), low('2026-W50'), low('2026-W53')], weeks, 'your')).toEqual([
      'Friends has been at 4 or lower for your last three check-ins.',
    ]);
    expect(observations([low('2026-W50'), low('2026-W53')], weeks, 'your')).toEqual([]);
    expect(observations([low('2026-W50'), low('2026-W51', 5), low('2026-W53')], weeks, 'your')).toEqual([]);
  });
  it('finds a low area behind an average of exactly 6', () => {
    expect(observations([at('2026-W53', { heart: 7, mind: 7, body: 4 })], weeks, 'your')).toEqual([
      'Health averages 6, while Body is at 4.',
    ]);
    expect(observations([at('2026-W53', { heart: 7, mind: 6, body: 4 })], weeks, 'your')).toEqual([]);
    expect(observations([at('2026-W53', { heart: 9, mind: 9, body: 5 })], weeks, 'your')).toEqual([]);
  });
  it('shows nothing without check-ins and never more than three', () => {
    expect(observations([], weeks, 'your')).toEqual([]);
    const busy = { friends: 9, family: 9, romantic: 3, heart: 9, mind: 9, body: 3, growth: 9, money: 9, mission: 3 };
    expect(observations(weeks.map((w) => at(w, busy)), weeks, 'your')).toHaveLength(3);
  });
});

describe('Joy', () => {
  const joys = (...scores: (number | null)[]) => scores.map((s, i) => at(weeks[i], {}, 6, s));
  it('never changes a group average', () => {
    for (const g of GROUPS) expect(groupAverage(at('2026-W53', {}, 6, 1), g.id)).toBe(groupAverage(at('2026-W53'), g.id));
    expect(observations([at('2026-W53', {}, 7, 2)], weeks, 'your')).toEqual([]);
  });
  it('is observed from its own first score, never from a missing one', () => {
    expect(observations(joys(null, 5, 6, 7), weeks, 'your')).toEqual(['Joy has gone up from 5 to 7 across these weeks.']);
    expect(observations(joys(null, null, null, 9), weeks, 'your')).toEqual([]);
    expect(observations(joys(9, 4, 4, 4), weeks, 'your')).toContain('Joy has been at 4 or lower for your last three check-ins.');
    expect(observations(joys(4, null, 4, 4), weeks, 'your')).toEqual([]);
  });
  it('follows the Us rules and is left out when one score is missing', () => {
    const us = (x: number | null, y: number | null) => compareCouple(at('2026-W53', {}, 6, x), at('2026-W53', {}, 6, y));
    expect(us(8, 7)).toEqual({ close: ['joy'], talk: [] });
    expect(us(8, 5)).toEqual({ close: [], talk: ['joy'] });
    expect(us(null, 3)).toEqual({ close: [], talk: [] });
    expect(us(null, null)).toEqual({ close: [], talk: [] });
  });
});

describe('Us', () => {
  const pair = (x: number, y: number) => compareCouple(at('2026-W53', { mind: x }, 6), at('2026-W53', { mind: y }, 6));
  it.each([
    [7, 7, 'close'], [7, 8, 'close'], [10, 9, 'close'], [6, 7, ''], [7, 9, ''],
    [5, 5, 'talk'], [5, 6, ''], [6, 9, 'talk'], [7, 10, 'talk'], [6, 8, ''], [1, 4, 'talk'],
  ])('%i and %i → %s', (x, y, expected) => {
    const { close, talk } = pair(x, y);
    expect([close.length ? 'close' : '', talk.length ? 'talk' : ''].join('')).toBe(expected);
  });
});

describe('login limit', () => {
  function fakeRedis() {
    const counts = new Map<string, number>();
    const multi = () => {
      const out: unknown[] = [];
      const add = (k: string, n: number) => (counts.set(k, (counts.get(k) ?? 0) + n), counts.get(k));
      const tx: Record<string, unknown> = { exec: async () => out };
      const on = (name: string, fn: (k: string) => unknown) => (tx[name] = (k: string) => (out.push(fn(k)), tx));
      on('get', (k) => counts.get(k) ?? null);
      on('ttl', () => 600);
      on('incr', (k) => add(k, 1));
      on('decr', (k) => add(k, -1));
      on('expire', () => 1);
      on('del', (k) => counts.delete(k));
      return tx;
    };
    return { multi } as unknown as Parameters<typeof limited>[0];
  }
  it('blocks the sixth attempt, even with the right PIN, and only for that address', async () => {
    const redis = fakeRedis();
    for (let i = 0; i < 5; i++) expect(await limited(redis, 'a', () => null)).toEqual({ value: null });
    expect(await limited(redis, 'a', () => 'david')).toEqual({ retryAfter: 600 });
    expect(await limited(redis, 'b', () => 'david')).toEqual({ value: 'david' });
  });
  it('clears an address after a success and blocks everyone after 30 failures', async () => {
    const redis = fakeRedis();
    for (let i = 0; i < 4; i++) await limited(redis, 'a', () => null);
    await limited(redis, 'a', () => 'david');
    for (let i = 0; i < 26; i++) expect(await limited(redis, `ip${i}`, () => null)).toEqual({ value: null });
    expect(await limited(redis, 'new', () => 'david')).toEqual({ retryAfter: 600 });
  });
  it('lets only five of many parallel guesses through', async () => {
    const redis = fakeRedis();
    let checked = 0;
    await Promise.all(Array.from({ length: 20 }, () => limited(redis, 'a', () => (checked++, null))));
    expect(checked).toBe(5);
  });
});
