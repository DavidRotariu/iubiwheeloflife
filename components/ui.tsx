'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { problem, send } from '@/lib/browser';

const never = () => () => {};
/** Reads something only the browser knows, and gives `server` until the page is live. */
export const useBrowser = <T extends string | number | boolean | null>(read: () => T, server: T) =>
  useSyncExternalStore(never, read, () => server);

/** Key words in large headings only: at smaller sizes the orange has too little contrast. */
export const Hi = ({ children }: { children: ReactNode }) => <span className="text-accent-text">{children}</span>;

export const Alert = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="border-l-4 border-ink py-1 pl-3 font-medium">{children}</p> : null;

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onClose={onClose}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 id={id} className="text-2xl">{title}</h2>
        <button type="button" className="btn-text -mt-2 shrink-0" onClick={() => ref.current?.close()}>Close</button>
      </div>
      {children}
    </dialog>
  );
}

/** Asks first, then deletes. */
export function DeleteDialog({ title, text, url, onClose, onDeleted }: {
  title: string; text: string; url: string; onClose: () => void; onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setBusy(true);
    const result = await send('DELETE', url);
    if (result.ok) return onDeleted();
    setBusy(false);
    setError(problem(result));
  }
  return (
    <Modal title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="mt-6 space-y-4">
        <Alert>{error}</Alert>
        <button type="button" className="btn w-full" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
    </Modal>
  );
}

/** A row of choices, built on radio buttons so that arrow keys work. */
export function Choice<T extends string | number>({ label, options, value, onChange, className = 'flex flex-wrap gap-2' }: {
  label: string; options: readonly (readonly [T, string])[]; value: T | null; onChange: (value: T) => void; className?: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className={className}>
        {options.map(([option, text]) => (
          <label key={option} className="relative">
            <input type="radio" name={name} className="sr-only" checked={option === value} onChange={() => onChange(option)} />
            <span className="pill">{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Ten large buttons. `tone` is the area's colour variable. */
export function ScoreInput({ label, tone, value, onChange }: {
  label: string; tone: string; value: number | null; onChange: (score: number) => void;
}) {
  const name = useId();
  const style = { '--tone': `var(--${tone})`, ...((tone === 'money' || tone === 'joy') && { '--on-tone': '#fff' }) } as CSSProperties;
  return (
    <fieldset style={style}>
      <legend className="sr-only">{label}, from 1 to 10</legend>
      <div className="grid grid-cols-5 gap-[8px]">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <label key={n} className="relative">
            <input type="radio" name={name} className="sr-only" checked={n === value} onChange={() => onChange(n)} />
            <span className="score">{n}</span>
          </label>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-base text-muted" aria-hidden="true">
        <span>Not at all</span><span>Completely</span>
      </div>
    </fieldset>
  );
}

export function Note({ label, value, onChange, max = 500 }: {
  label: string; value: string; onChange: (value: string) => void; max?: number;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">{label} <span className="font-normal text-muted">Optional</span></label>
      <textarea id={id} rows={2} maxLength={max} className="field field-sizing-content max-h-60" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
