import { keys } from '@/lib/keys';
import { goalInput, type SharedGoal } from '@/lib/schema';
import { json, redis, withUser } from '@/lib/server';

export const POST = (request: Request) =>
  withUser(request, async (user) => {
    const input = goalInput.parse(await request.json());
    const now = new Date().toISOString();
    const goal: SharedGoal = {
      ...input, id: crypto.randomUUID(), status: 'active', createdBy: user, createdAt: now, updatedAt: now,
    };
    await redis().hset(keys.goals(), { [goal.id]: goal });
    return json({ goal }, 201);
  });
