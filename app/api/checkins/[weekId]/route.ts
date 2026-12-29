import { keys } from '@/lib/keys';
import { BadRequest, entriesToSave } from '@/lib/save';
import { checkInInput, checkInSchema } from '@/lib/schema';
import { json, parseEntry, redis, withUser } from '@/lib/server';
import { isEditableWeek } from '@/lib/week';

type Context = RouteContext<'/api/checkins/[weekId]'>;

async function weekFrom({ params }: Context) {
  const { weekId } = await params;
  if (!isEditableWeek(weekId)) throw new BadRequest('Not a past or current week');
  return weekId;
}

export const PUT = (request: Request, context: Context) =>
  withUser(request, async (user) => {
    const weekId = await weekFrom(context);
    const input = checkInInput.parse(await request.json());
    const key = keys.checkins(user);
    const reviewedWeek = input.previousFocus?.weekId ?? weekId;
    const found = await redis().hmget<Record<string, unknown>>(key, weekId, reviewedWeek);
    const read = (week: string) => parseEntry(checkInSchema, found?.[week], key, week);
    const entries = entriesToSave(weekId, input, read(weekId), read(reviewedWeek), new Date().toISOString());
    await redis().hset(key, entries);
    return json({ checkIn: entries[weekId] });
  });

export const DELETE = (request: Request, context: Context) =>
  withUser(request, async (user) => {
    await redis().hdel(keys.checkins(user), await weekFrom(context));
    return json({ ok: true });
  });
