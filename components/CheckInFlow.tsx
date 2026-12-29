'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clearDraft, problem, readDraft, send, writeDraft } from '@/lib/browser';
import type { CheckIn, CheckInInput, FocusItem } from '@/lib/schema';
import type { UserId } from '@/lib/session';
import { areaLabel, NAMES, OUTCOMES, QUESTIONS, weekRange } from '@/lib/text';
import { addWeeks } from '@/lib/week';
import { AREAS, type AreaId } from '@/lib/wheel';
import { Alert, Choice, Hi, Modal, Note, ScoreInput, useBrowser } from './ui';
import { Wheel, type Scores } from './Wheel';

type Rating = { score: number | null; note: string };
type Outcome = NonNullable<FocusItem['outcome']>;
type Step = 'review' | 'feeling' | AreaId | 'adjust' | 'effort';
type Draft = {
  step: Step;
  feeling: Rating;
  areas: Record<AreaId, Rating>;
  focus: { id: string; area: AreaId; action: string }[];
  review: Record<string, { outcome: Outcome; outcomeNote: string }>;
};
type Props = {
  user: UserId; weekId: string; current: string; existing: CheckIn | null; earlier: CheckIn | null; resume: boolean;
};

const OUTCOME_OPTIONS = Object.entries(OUTCOMES) as [Outcome, string][];
const EXAMPLES: Record<AreaId, string> = {
  friends: 'Call Andrei on Wednesday', family: 'Have lunch with my parents on Sunday', romantic: 'Plan a phone-free evening',
  heart: 'Write three lines before bed', mind: 'One hour without my phone each evening', body: 'Walk 30 minutes on Tuesday and Thursday',
  growth: 'Read one chapter on Saturday', money: 'Look through this month’s spending', mission: 'Block two hours for the work I care about',
};

function blank(existing: CheckIn | null, step: Step): Draft {
  return {
    step,
    feeling: existing?.feeling ?? { score: null, note: '' },
    areas: existing?.areas ?? (Object.fromEntries(AREAS.map((a) => [a.id, { score: null, note: '' }])) as Record<AreaId, Rating>),
    focus: existing?.focus.map(({ id, area, action }) => ({ id, area, action })) ?? [],
    review: {},
  };
}

/** An unfinished check-in from this device, or null if there is none or it cannot be read. */
function stored(user: UserId, weekId: string, steps: Step[], empty: Draft): Draft | null {
  try {
    const draft = JSON.parse(readDraft(user, weekId) ?? 'null') as Draft | null;
    if (!draft?.areas || !AREAS.every((a) => draft.areas[a.id])) return null;
    return { ...empty, ...draft, step: steps.includes(draft.step) ? draft.step : steps[0] };
  } catch {
    return null;
  }
}

/** Drafts live in the browser, so the flow only starts once the page is live. */
export function CheckInFlow(props: Props) {
  return useBrowser(() => true, false) ? <Start {...props} /> : null;
}

function Start(props: Props) {
  const { user, weekId, existing, earlier, resume } = props;
  // Fixed when the flow opens, so that a refresh in the background cannot change the steps.
  const [toReview] = useState(() => earlier?.focus.filter((f) => f.outcome === null) ?? []);
  const steps: Step[] = [...(toReview.length ? (['review'] as const) : []), 'feeling', ...AREAS.map((a) => a.id), 'adjust', 'effort'];
  const empty = blank(existing, steps[0]);
  const [found] = useState(() => stored(user, weekId, steps, empty));
  const [begin, setBegin] = useState<Draft | null>(found ? (resume ? found : null) : empty);

  if (begin) return <Flow {...props} steps={steps} toReview={toReview} initial={begin} />;
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-5 px-5 text-center">
      <p className="text-muted">{weekRange(weekId)}</p>
      <h1 className="text-4xl">Pick up where you <Hi>left off</Hi>?</h1>
      <p>You have an unfinished check-in for this week on this device.</p>
      <button className="btn" onClick={() => setBegin(found)}>Continue</button>
      <button className="btn-text justify-center" onClick={() => { clearDraft(user, weekId); setBegin(empty); }}>
        {existing ? 'Discard it and use the saved one' : 'Start over'}
      </button>
    </main>
  );
}

function Flow({ user, weekId, current, earlier, steps, toReview, initial }: Props & {
  steps: Step[]; toReview: FocusItem[]; initial: Draft;
}) {
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState<AreaId | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { step, feeling, areas, focus, review } = draft;
  const index = steps.indexOf(step);
  const scores: Scores = Object.fromEntries(AREAS.map((a) => [a.id, areas[a.id].score]));

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step && !saved) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step, saved]);

  function change(patch: Partial<Draft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    writeDraft(user, weekId, next);
  }
  function go(to: Step, why = '') {
    setMessage(why);
    setFailed(false);
    change({ step: to });
  }
  const rate = (area: AreaId, patch: Partial<Rating>) => change({ areas: { ...areas, [area]: { ...areas[area], ...patch } } });

  async function save() {
    if (feeling.score === null) return go('feeling', 'This one still needs a score.');
    const missing = AREAS.find((a) => areas[a.id].score === null);
    if (missing) return go(missing.id, 'This one still needs a score.');
    const unwritten = focus.find((f) => !f.action.trim());
    if (unwritten) {
      document.getElementById(unwritten.id)?.focus();
      return setMessage(`Write one small action for ${areaLabel(unwritten.area)}, or unselect it.`);
    }

    const outcomes = toReview.filter((f) => review[f.id]).map((f) => ({ id: f.id, ...review[f.id] }));
    const body = {
      feeling, areas, focus,
      ...(earlier && outcomes.length && { previousFocus: { weekId: earlier.weekId, outcomes } }),
    } as CheckInInput;
    setSaving(true);
    setMessage('');
    const result = await send('PUT', `/api/checkins/${weekId}`, body);
    setSaving(false);
    setFailed(!result.ok);
    if (!result.ok) return setMessage(`${problem(result)} Everything you wrote is still here.`);
    clearDraft(user, weekId);
    setSaved(true);
  }

  if (saved)
    return (
      <main className="mx-auto flex min-h-dvh max-w-5xl flex-col items-center justify-center gap-8 px-5 py-8">
        <Wheel key="saved" grow scores={scores} name="Your finished wheel" className="w-full max-w-[min(34rem,62dvh)]" />
        <h1 ref={heading} tabIndex={-1} className="text-center text-5xl outline-none">All <Hi>done</Hi>, {NAMES[user]}</h1>
        <Link className="btn w-full max-w-xs" replace href={weekId === current ? '/' : `/week/${user}/${weekId}`}>See the week</Link>
      </main>
    );

  const title = (children: ReactNode) => (
    <h1 ref={heading} tabIndex={-1} className="text-[1.75rem] outline-none md:text-5xl">{children}</h1>
  );
  const before = (score: number | undefined, chosen: number | null) =>
    earlier && score !== undefined && chosen !== null ? (
      <p className="text-muted" aria-live="polite">
        {earlier.weekId === addWeeks(weekId, -1) ? 'The week before' : `Last time, ${weekRange(earlier.weekId)}`}: {score}
      </p>
    ) : null;

  let content: ReactNode;
  let skippable = false;
  if (step === 'review') {
    skippable = !toReview.some((f) => review[f.id]);
    content = (
      <>
        {title(<>How did last time’s <Hi>effort</Hi> go?</>)}
        {toReview.map((f) => (
          <div key={f.id} className="space-y-3 border-t border-rule pt-4">
            <p className="wrap-anywhere"><span className="font-semibold">{areaLabel(f.area)}:</span> {f.action}</p>
            <Choice
              label={f.action} options={OUTCOME_OPTIONS} value={review[f.id]?.outcome ?? null}
              onChange={(outcome) => change({ review: { ...review, [f.id]: { outcomeNote: review[f.id]?.outcomeNote ?? '', outcome } } })}
            />
            {review[f.id] && (
              <Note
                label="Anything to remember?" max={300} value={review[f.id].outcomeNote}
                onChange={(outcomeNote) => change({ review: { ...review, [f.id]: { ...review[f.id], outcomeNote } } })}
              />
            )}
          </div>
        ))}
      </>
    );
  } else if (step === 'feeling') {
    skippable = feeling.score === null;
    content = (
      <>
        {title(<>How have you been <Hi>feeling</Hi> overall?</>)}
        <ScoreInput label="Overall feeling" tone="accent" value={feeling.score} onChange={(score) => change({ feeling: { ...feeling, score } })} />
        {before(earlier?.feeling.score, feeling.score)}
        <Note label="What was behind it?" value={feeling.note} onChange={(note) => change({ feeling: { ...feeling, note } })} />
      </>
    );
  } else if (step === 'adjust') {
    content = (
      <>
        {title(<>Does this look <Hi>right</Hi>?</>)}
        <p>Drag a slice to change its score. Tap it to change the score and the note.</p>
      </>
    );
  } else if (step === 'effort') {
    skippable = false;
    const sorted = [...AREAS].sort((a, b) => (areas[a.id].score ?? 11) - (areas[b.id].score ?? 11));
    const chip = ({ id, label }: (typeof AREAS)[number]) => {
      const chosen = focus.some((f) => f.area === id);
      return (
        <label key={id} className={`relative ${!chosen && focus.length >= 2 ? 'opacity-55' : ''}`}>
          <input
            type="checkbox" className="sr-only" checked={chosen} disabled={!chosen && focus.length >= 2}
            onChange={() => {
              setMessage('');
              if (chosen) return change({ focus: focus.filter((f) => f.area !== id) });
              const item = { id: crypto.randomUUID(), area: id, action: '' };
              change({ focus: [...focus, item] });
              requestAnimationFrame(() => document.getElementById(item.id)?.scrollIntoView({ block: 'center' }));
            }}
          />
          <span className="pill">{label}{areas[id].score !== null && <span className="ml-1.5 font-normal">{areas[id].score}</span>}</span>
        </label>
      );
    };
    content = (
      <>
        {title(<>What deserves a little <Hi>effort</Hi>?</>)}
        <p>Pick one or two areas for the week ahead and write one small, concrete action for each. You can also leave this empty.</p>
        <fieldset>
          <legend className="mb-2 font-semibold">Your lowest three</legend>
          <div className="flex flex-wrap gap-2">{sorted.slice(0, 3).map(chip)}</div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">Or any other</legend>
          <div className="flex flex-wrap gap-2">{sorted.slice(3).map(chip)}</div>
        </fieldset>
        {focus.map((f) => (
          <div key={f.id}>
            <label htmlFor={f.id} className="mb-1.5 block font-medium">One action for {areaLabel(f.area)}</label>
            <input
              id={f.id} className="field" maxLength={200} value={f.action} placeholder={EXAMPLES[f.area]}
              onChange={(e) => change({ focus: focus.map((x) => (x.id === f.id ? { ...x, action: e.target.value } : x)) })}
            />
          </div>
        ))}
      </>
    );
  } else {
    const [lead, key] = QUESTIONS[step];
    skippable = areas[step].score === null;
    content = (
      <>
        {title(<>{lead} <Hi>{key}</Hi>?</>)}
        <ScoreInput key={step} label={areaLabel(step)} tone={step} value={areas[step].score} onChange={(score) => { setMessage(''); rate(step, { score }); }} />
        {before(earlier?.areas[step].score, areas[step].score)}
        <Note key={`${step}-note`} label="Why this score?" value={areas[step].note} onChange={(note) => rate(step, { note })} />
      </>
    );
  }

  const adjusting = step === 'adjust';
  const last = step === 'effort';
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <header className="flex items-center gap-4">
        <div className="flex-1">
          <p className="text-muted">{weekRange(weekId)}</p>
          <div
            role="progressbar" aria-label="Check-in" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1}
            className="mt-1 h-1.5 overflow-hidden rounded-full bg-rule"
          >
            <div className="h-full rounded-full bg-ink transition-[width] duration-300" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
          </div>
        </div>
        <Link href="/" className="btn-text">Leave</Link>
      </header>

      <div className="flex flex-1 flex-col gap-4 py-4 md:flex-row md:items-center md:gap-14">
        <Wheel
          scores={scores}
          current={AREAS.some((a) => a.id === step) ? (step as AreaId) : undefined}
          adjust={adjusting ? { onScore: (area, score) => rate(area, { score }), onOpen: setEditing } : undefined}
          className={`mx-auto w-full shrink-0 md:w-[48%] md:max-w-[30rem] ${adjusting ? 'max-w-[min(34rem,60dvh)]' : 'max-w-[min(20rem,36dvh)]'}`}
        />
        <div className="min-w-0 flex-1 space-y-4 md:space-y-6">{content}</div>
      </div>

      <footer className="sticky bottom-0 z-10 -mx-5 space-y-3 bg-bg px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Alert>{message}</Alert>
        <div className="flex gap-3">
          {index > 0 && <button type="button" className="btn btn-quiet" onClick={() => go(steps[index - 1])}>Back</button>}
          {last ? (
            <button type="button" className="btn flex-1" disabled={saving} onClick={save}>
              {saving ? 'Saving…' : failed ? 'Try again' : focus.length ? 'Save check-in' : 'Save without an effort'}
            </button>
          ) : (
            <button type="button" className={`btn flex-1 ${skippable ? 'btn-quiet' : ''}`} onClick={() => go(steps[index + 1])}>
              {skippable ? 'Skip for now' : 'Next'}
            </button>
          )}
        </div>
      </footer>

      {editing && (
        <Modal title={areaLabel(editing)} onClose={() => setEditing(null)}>
          <div className="space-y-4">
            <ScoreInput label={areaLabel(editing)} tone={editing} value={areas[editing].score} onChange={(score) => rate(editing, { score })} />
            <Note label="Why this score?" value={areas[editing].note} onChange={(note) => rate(editing, { note })} />
          </div>
        </Modal>
      )}
    </main>
  );
}
