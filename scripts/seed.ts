// Writes 12 weeks of sample data for both people. Development only: npm run seed
import { Redis } from '@upstash/redis';
import { DEV_PREFIX, keys, prefix } from '../lib/keys.ts';
import type { CheckIn, SharedGoal } from '../lib/schema.ts';
import type { UserId } from '../lib/session.ts';
import type { FocusArea } from '../lib/areas.ts';
import { addWeeks, weekIdOf } from '../lib/week.ts';
import { AREAS, type AreaId } from '../lib/wheel.ts';

if (prefix() !== DEV_PREFIX) {
  console.error('Refusing to run: sample data may only be written to the development prefix.');
  process.exit(1);
}
const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
if (!url || !token) {
  console.error('KV_REST_API_URL and KV_REST_API_TOKEN are missing. Put them in .env.local.');
  process.exit(1);
}
const redis = new Redis({ url, token });

/** First and last score per area, in the order of the wheel. The weeks in between move from one to the other. */
const PEOPLE: Record<UserId, { from: number[]; to: number[]; missed: number[]; joy: number; notes: Partial<Record<AreaId, string>> }> = {
  david: {
    from: [6, 8, 7, 6, 5, 4, 6, 6, 7], to: [4, 8, 8, 8, 7, 5, 5, 7, 8], missed: [3, 8], joy: 7,
    notes: { friends: 'N-am mai ieșit cu băieții de mult.', body: 'Sala doar o dată, dar am dormit mai bine.', mission: 'The new project finally makes sense.' },
  },
  ioana: {
    from: [7, 6, 7, 5, 6, 6, 8, 5, 6], to: [8, 7, 9, 7, 4, 8, 8, 5, 4], missed: [5, 6], joy: 4,
    notes: { mind: 'Prea multe lucruri deodată, greu să mă concentrez.', romantic: 'Our Friday evening was lovely.', mission: 'Încă nu știu ce vreau de la job.' },
  },
};
const ACTIONS: [FocusArea, string][] = [
  ['friends', 'Call Andrei on Wednesday'], ['body', 'Walk 30 minutes on Tuesday and Thursday'],
  ['joy', 'Play tennis on Saturday, just for fun'], ['mind', 'One hour without my phone each evening'], ['money', 'Look through this month’s spending'],
];
const OUTCOMES = ['done', 'partly', 'not_done', 'done'] as const;
const WEEKS = 12;
const current = weekIdOf();

for (const user of ['david', 'ioana'] as const) {
  const { from, to, missed, joy, notes } = PEOPLE[user];
  const entries: Record<string, CheckIn> = {};
  for (let i = 0; i < WEEKS; i++) {
    if (missed.includes(i)) continue;
    const weekId = addWeeks(current, i - WEEKS + 1);
    const latest = i === WEEKS - 1;
    const wobble = (n: number) => (latest || i === 0 ? 0 : ((i * 7 + n * 5) % 3) - 1);
    const score = (n: number) => Math.max(1, Math.min(10, Math.round(from[n] + ((to[n] - from[n]) * i) / (WEEKS - 1)) + wobble(n)));
    const [area, action] = ACTIONS[(i + (user === 'david' ? 0 : 2)) % ACTIONS.length];
    const at = new Date(Date.now() - (WEEKS - 1 - i) * 7 * 86_400_000).toISOString();
    entries[weekId] = {
      weekId,
      feeling: { score: Math.min(10, 5 + ((i * 5 + user.length) % 4)), note: latest ? 'O săptămână plină, dar bună.' : '' },
      areas: Object.fromEntries(
        AREAS.map((a, n) => [a.id, { score: score(n), note: latest || i % 4 === n % 4 ? (notes[a.id] ?? '') : '' }]),
      ) as CheckIn['areas'],
      // The first weeks are from before Joy was added.
      joy: i < 4 ? null : { score: Math.max(1, Math.min(10, joy + ((i * 5) % 4) - 1)), note: latest ? 'Am râs mult sâmbătă seara.' : '' },
      focus: i % 3 === 2 && !latest ? [] : [{ id: crypto.randomUUID(), area, action, outcome: latest ? null : OUTCOMES[i % 4], outcomeNote: '' }],
      createdAt: at,
      updatedAt: at,
    };
  }
  await redis.hset(keys.checkins(user), entries);
  console.log(`${user}: ${Object.keys(entries).length} check-ins`);
}

const now = new Date().toISOString();
const goal = (id: string, title: string, area: AreaId | null, why: string, createdBy: UserId, status: SharedGoal['status']): SharedGoal =>
  ({ id, title, area, why, status, createdBy, createdAt: now, updatedAt: now });
// Fixed ids, so that running this twice does not add the goals twice.
const goals = [
  goal('11111111-1111-4111-8111-111111111111', 'A weekend in the mountains', 'romantic', 'Fără telefoane, doar noi doi.', 'ioana', 'active'),
  goal('22222222-2222-4222-8222-222222222222', 'Cook at home four evenings a week', 'body', '', 'david', 'active'),
  goal('33333333-3333-4333-8333-333333333333', 'Learn to dance', null, '', 'ioana', 'let_go'),
];
await redis.hset(keys.goals(), Object.fromEntries(goals.map((g) => [g.id, g])));
console.log(`goals: ${goals.length}. Everything is under ${DEV_PREFIX}`);
