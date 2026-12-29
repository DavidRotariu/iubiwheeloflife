import { z } from 'zod';
import { keys } from '@/lib/keys';
import { goalPatch, goalSchema } from '@/lib/schema';
import { json, parseEntry, redis, withUser } from '@/lib/server';

type Context = RouteContext<'/api/goals/[id]'>;
const idFrom = async ({ params }: Context) => z.uuid().parse((await params).id);

export const PATCH = (request: Request, context: Context) =>
  withUser(request, async () => {
    const id = await idFrom(context);
    const patch = goalPatch.parse(await request.json());
    const goal = parseEntry(goalSchema, await redis().hget(keys.goals(), id), keys.goals(), id);
    if (!goal) return json({ error: 'That goal no longer exists.' }, 404);
    const updated = { ...goal, ...patch, updatedAt: new Date().toISOString() };
    await redis().hset(keys.goals(), { [id]: updated });
    return json({ goal: updated });
  });

export const DELETE = (request: Request, context: Context) =>
  withUser(request, async () => {
    await redis().hdel(keys.goals(), await idFrom(context));
    return json({ ok: true });
  });
