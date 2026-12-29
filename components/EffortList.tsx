import type { FocusItem } from '@/lib/schema';
import { areaLabel, OUTCOMES } from '@/lib/text';

export function EffortList({ title, items }: { title: string; items: FocusItem[] }) {
  return (
    <section className="border-t border-rule pt-5 text-left">
      <h2 className="mb-3 text-xl">{title}</h2>
      <ul className="space-y-3">
        {items.map((f) => (
          <li key={f.id} className="flex gap-3">
            <span className="mt-2 size-3 shrink-0 rounded-full" style={{ background: `var(--${f.area})` }} aria-hidden="true" />
            <div className="min-w-0 wrap-anywhere">
              <p>{f.action}</p>
              <p className="text-muted">{areaLabel(f.area)}{f.outcome && ` · ${OUTCOMES[f.outcome]}`}</p>
              {f.outcomeNote && <p className="whitespace-pre-line text-muted">{f.outcomeNote}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
