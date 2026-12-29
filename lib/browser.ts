import type { UserId } from './session';

/** Sends JSON to the app's own API. `status` is 0 when there is no connection. */
export async function send(method: string, url: string, body?: unknown) {
  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data: { error?: string; retryAfter?: number; user?: UserId } = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: {} as { error?: string; retryAfter?: number; user?: UserId } };
  }
}

export function problem({ status, data }: { status: number; data: { error?: string } }): string {
  if (status === 0) return 'There is no connection right now.';
  if (status === 401) return 'You have been logged out. Log in again in another tab, then come back here.';
  return data.error ?? 'Something went wrong.';
}

const DRAFT = 'our-wheel.draft.';
const draftKey = (user: UserId, weekId: string) => `${DRAFT}${user}.${weekId}`;

// Storage can be full or switched off. The check-in still works then, it just cannot be continued later.
export function readDraft(user: UserId, weekId: string): string | null {
  try { return localStorage.getItem(draftKey(user, weekId)); } catch { return null; }
}
export function writeDraft(user: UserId, weekId: string, draft: unknown) {
  try { localStorage.setItem(draftKey(user, weekId), JSON.stringify(draft)); } catch {}
}
export function clearDraft(user: UserId, weekId: string) {
  try { localStorage.removeItem(draftKey(user, weekId)); } catch {}
}
export function clearAllDrafts() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(DRAFT)) localStorage.removeItem(key);
  } catch {}
}
