import { json, loadData, withUser } from '@/lib/server';

export const GET = (request: Request) => withUser(request, async (user) => json(await loadData(user)));
