'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ALL_AREAS, type FocusArea } from '@/lib/areas';
import { problem, send } from '@/lib/browser';
import type { SharedGoal } from '@/lib/schema';
import { areaLabel, NAMES } from '@/lib/text';
import { Alert, DeleteDialog, Modal, Note } from './ui';

export function Goals({ goals }: { goals: SharedGoal[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<SharedGoal | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SharedGoal | null>(null);
  const [error, setError] = useState('');
  const active = goals.filter((g) => g.status === 'active');
  const past = goals.filter((g) => g.status !== 'active');

  async function setStatus(goal: SharedGoal, status: SharedGoal['status']) {
    const result = await send('PATCH', `/api/goals/${goal.id}`, { status });
    setError(result.ok ? '' : problem(result));
    router.refresh();
  }
  const item = (g: SharedGoal) => (
    <li key={g.id} className="border-b border-rule py-4">
      <h3 className="text-xl wrap-anywhere">{g.title}</h3>
      <p className="text-muted">
        {[g.area && areaLabel(g.area), `Added by ${NAMES[g.createdBy]}`, g.status === 'done' && 'Done', g.status === 'let_go' && 'Let go'].filter(Boolean).join(' · ')}
      </p>
      {g.why && <p className="mt-1 whitespace-pre-line wrap-anywhere">{g.why}</p>}
      <div className="mt-1 flex flex-wrap gap-x-6">
        {g.status === 'active' ? (
          <>
            <button type="button" className="btn-text" onClick={() => setStatus(g, 'done')}>Mark as done</button>
            <button type="button" className="btn-text" onClick={() => setStatus(g, 'let_go')}>Let go</button>
          </>
        ) : (
          <button type="button" className="btn-text" onClick={() => setStatus(g, 'active')}>Bring back</button>
        )}
        <button type="button" className="btn-text" onClick={() => setEditing(g)}>Edit</button>
        <button type="button" className="btn-text" onClick={() => setDeleting(g)}>Delete</button>
      </div>
    </li>
  );

  return (
    <section className="border-t border-rule pt-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl md:text-3xl">Our goals</h2>
        <button type="button" className="btn btn-quiet" onClick={() => setEditing('new')}>Add a goal</button>
      </div>
      <div className="mt-3 max-w-3xl">
        <Alert>{error}</Alert>
        {active.length === 0 && <p>No goals in progress. Add something you want to do together.</p>}
        {active.length > 3 && <p className="text-muted">You have {active.length} active goals. Three or fewer are easier to keep in mind.</p>}
        <ul>{active.map(item)}</ul>
        {past.length > 0 && (
          <details className="mt-4">
            <summary className="btn-text">Done and let go ({past.length})</summary>
            <ul>{past.map(item)}</ul>
          </details>
        )}
      </div>
      {editing && <GoalForm goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); router.refresh(); }} />}
      {deleting && (
        <DeleteDialog
          title="Delete this goal?" text={`“${deleting.title}” will be gone for both of you.`} url={`/api/goals/${deleting.id}`}
          onClose={() => setDeleting(null)} onDeleted={() => { setDeleting(null); router.refresh(); }}
        />
      )}
    </section>
  );
}

function GoalForm({ goal, onClose, onSaved }: { goal: SharedGoal | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(goal?.title ?? '');
  const [area, setArea] = useState<FocusArea | ''>(goal?.area ?? '');
  const [why, setWhy] = useState(goal?.why ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError('Give the goal a name.');
    setBusy(true);
    const result = await send(goal ? 'PATCH' : 'POST', goal ? `/api/goals/${goal.id}` : '/api/goals', { title, area: area || null, why });
    if (result.ok) return onSaved();
    setBusy(false);
    setError(problem(result));
  }
  return (
    <Modal title={goal ? 'Edit goal' : 'A new goal'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block font-medium">What do you want to do together?</span>
          <input className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-medium">Area <span className="font-normal text-muted">Optional</span></span>
          <select className="field" value={area} onChange={(e) => setArea(e.target.value as FocusArea | '')}>
            <option value="">No area</option>
            {ALL_AREAS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <Note label="Why does it matter?" max={300} value={why} onChange={setWhy} />
        <Alert>{error}</Alert>
        <button className="btn w-full" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button>
      </form>
    </Modal>
  );
}
