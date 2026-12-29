'use client';

import { memo, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { FocusArea } from '@/lib/areas';
import { JOY_LABEL, JOY_VIEWBOX, joyPath, joyScoreAt, joyScorePosition, joyWedge } from '@/lib/joy';
import { useBrowser } from './ui';
import { AREAS, SLICE_DEG, WHEEL, areaIndexAt, labelPath, polar, scoreAt, scorePosition, slicePath, type AreaId } from '@/lib/wheel';

export type Scores = Partial<Record<AreaId, number | null>>;

const { c, plate, rim, size } = WHEEL;
const point = ([x, y]: [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const list = (scores: Scores) => AREAS.map((a) => scores[a.id] ?? 0);

/** The whole wedge from the centre to the rim: the touch target and the focus ring. */
const wedge = (i: number) =>
  `M${c} ${c}L${point(polar(rim, i * SLICE_DEG))}A${rim} ${rim} 0 0 1 ${point(polar(rim, (i + 1) * SLICE_DEG))}Z`;

/** Faint folds from the centre: position across the slice, width in degrees, and shade. */
const FOLDS = [
  [0.13, 2.6, 'light'], [0.29, 1.6, 'dark'], [0.44, 3.6, 'light'], [0.6, 1.8, 'dark'], [0.73, 2.2, 'light'], [0.88, 2.4, 'dark'],
] as const;

function folds(index: number, score: number, shade: 'light' | 'dark') {
  const r = (Math.min(score, 10) / 10) * plate - 5;
  if (r < 12) return '';
  return FOLDS.map(([at, width, kind], n) => {
    if (kind !== shade) return '';
    const deg = (index + at + (((index * 7 + n * 5) % 9) - 4) * 0.012) * SLICE_DEG;
    const reach = r * (0.82 + ((index * 3 + n * 4) % 7) * 0.03);
    const belly = reach * 0.6;
    return `M${c} ${c}L${point(polar(belly, deg - width / 2))}L${point(polar(reach, deg))}L${point(polar(belly, deg + width / 2))}Z`;
  }).join('');
}

/** `index` is where the slice points. It decides where its folds run. */
const Slice = memo(function Slice({ index, color, d, score, detailed }: {
  index: number; color: string; d: string; score: number; detailed: boolean;
}) {
  return (
    <>
      <path d={d} fill={`var(--${color})`} stroke={detailed ? 'var(--tear)' : 'none'} strokeWidth="1.2" />
      {detailed && (
        <>
          <path d={folds(index, score, 'light')} fill="url(#wheel-fold-light)" />
          <path d={folds(index, score, 'dark')} fill="url(#wheel-fold-dark)" />
        </>
      )}
    </>
  );
});

const Shadow = ({ paths }: { paths: string[] }) => (
  <g fill="#4a2a10" stroke="#4a2a10" strokeLinejoin="round" transform="translate(0 2.5)">
    {[2, 6, 11].map((width) => (
      <g key={width} opacity="0.055" strokeWidth={width}>{paths.map((d, i) => <path key={i} d={d} />)}</g>
    ))}
  </g>
);

const Dashed = ({ d }: { d: string }) => (
  <path d={d} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeDasharray="7 6" strokeLinejoin="round" />
);

function Handwritten({ at: [x, y], tilt, color, children }: { at: [number, number]; tilt: number; color?: string; children: ReactNode }) {
  return (
    <text
      aria-hidden="true" className="wheel-score" textAnchor="middle" dominantBaseline="central" style={{ fill: color }}
      transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt})`}
    >
      {children}
    </text>
  );
}

const settle = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;

type Held = { index: number; value: number } | null;

/** Moves the drawn slices softly towards their scores. While a slice is dragged it follows the finger. */
function useSettled(target: number[], grow: boolean, held: Held, delay = 0) {
  const [shown, setShown] = useState(() => (grow ? target.map(() => 0) : target));
  const latest = useRef(shown);
  const goal = target.join();
  const holding = held !== null;
  const still = useBrowser(() => matchMedia('(prefers-reduced-motion: reduce)').matches, false);

  useEffect(() => {
    if (holding) return;
    const to = goal.split(',').map(Number);
    const from = latest.current;
    if (from.join() === goal) return;
    const stagger = from.every((v) => v === 0) ? 55 : 0;
    const wait = stagger && delay;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      let done = true;
      latest.current = to.map((end, i) => {
        const p = still ? 1 : Math.min(1, Math.max(0, (now - start - i * stagger - wait) / 520));
        if (p < 1) done = false;
        return p === 1 ? end : Math.max(0, from[i] + (end - from[i]) * settle(p));
      });
      setShown(latest.current);
      if (!done) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [goal, holding, delay, still]);

  // So that letting go settles from where the finger was.
  useEffect(() => {
    if (held) latest.current = latest.current.map((v, i) => (i === held.index ? held.value : v));
  }, [held]);

  const now = still ? target : shown;
  return held ? now.map((v, i) => (i === held.index ? held.value : v)) : now;
}

/** Safari selects text during a mouse drag, even one that starts on something unselectable. */
const noSelection = (e: MouseEvent) => e.preventDefault();

/** Dragging and tapping. The slice under the finger is kept until the finger lifts, wherever it goes. */
function useDrag(locate: (x: number, y: number) => number | null, onScore: (index: number, score: number) => void, onOpen: (index: number) => void, toScore = scoreAt) {
  const svg = useRef<SVGSVGElement>(null);
  const press = useRef<{ id: number; index: number; x: number; y: number; score: number | null } | null>(null);
  const [held, setHeld] = useState<Held>(null);

  function toViewBox(e: PointerEvent) {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    return matrix ? new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix) : null;
  }
  function onPointerDown(e: PointerEvent) {
    const p = toViewBox(e);
    const index = p && locate(p.x, p.y);
    if (press.current || index === null || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { id: e.pointerId, index, x: e.clientX, y: e.clientY, score: null };
  }
  function onPointerMove(e: PointerEvent) {
    const start = press.current;
    if (start?.id !== e.pointerId) return;
    if (start.score === null && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    const p = toViewBox(e);
    if (!p) return;
    setHeld({ index: start.index, value: Math.max(1, Math.min(10, (Math.hypot(p.x - c, p.y - c) / plate) * 10)) });
    const score = toScore(p.x, p.y);
    if (score !== start.score) onScore(start.index, score);
    start.score = score;
  }
  function end(e: PointerEvent) {
    const start = press.current;
    if (start?.id !== e.pointerId) return;
    press.current = null;
    setHeld(null);
    if (start.score === null && e.type === 'pointerup') onOpen(start.index);
  }
  // Losing the capture is the last thing that happens, also when iOS takes the touch away.
  return { svg, held, handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end, onMouseDown: noSelection } };
}

function SliderSlice({ label, score, d, onScore, onOpen }: {
  label: string; score: number | null; d: string; onScore: (score: number) => void; onOpen: () => void;
}) {
  function key(e: KeyboardEvent) {
    const now = score ?? 0;
    const next = { ArrowUp: now + 1, ArrowRight: now + 1, ArrowDown: now - 1, ArrowLeft: now - 1, Home: 1, End: 10 }[e.key];
    if (next !== undefined) onScore(Math.max(1, Math.min(10, next)));
    else if (e.key === 'Enter' || e.key === ' ') onOpen();
    else return;
    e.preventDefault();
  }
  return (
    <g
      role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={10} aria-valuenow={score ?? 1}
      aria-valuetext={score ? `${score} out of 10` : 'Not scored yet'} onKeyDown={key}
    >
      <path className="focus-ring" d={d} fill="transparent" strokeWidth="4" strokeLinejoin="round" />
    </g>
  );
}

const Folds = () => (
  <defs>
    <radialGradient id="wheel-fold-light" gradientUnits="userSpaceOnUse" cx={c} cy={c} r={plate}>
      <stop offset="0" stopColor="#fff" stopOpacity="0.24" />
      <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
    </radialGradient>
    <radialGradient id="wheel-fold-dark" gradientUnits="userSpaceOnUse" cx={c} cy={c} r={plate}>
      <stop offset="0" stopColor="#40160a" stopOpacity="0.16" />
      <stop offset="1" stopColor="#40160a" stopOpacity="0.03" />
    </radialGradient>
  </defs>
);

type Adjust = { onScore: (area: FocusArea, score: number) => void; onOpen: (area: FocusArea) => void };

type Props = {
  scores: Scores;
  /** Drawn as a dashed line on top, for comparing two weeks. */
  outline?: Scores;
  /** No labels, numbers or paper details. For lists. */
  mini?: boolean;
  /** Slices grow from the centre when the wheel first appears. */
  grow?: boolean;
  /** False hides the handwritten scores. */
  numbers?: boolean;
  /** Quietens every label except this one. */
  current?: AreaId;
  name?: string;
  adjust?: Adjust;
  className?: string;
};

export function Wheel({ scores, outline, mini = false, grow = false, numbers = true, current, name, adjust, className = '' }: Props) {
  const id = useId();
  const { svg, held, handlers } = useDrag(
    (x, y) => (Math.hypot(x - c, y - c) > rim + 12 ? null : areaIndexAt(x, y)),
    (i, score) => adjust?.onScore(AREAS[i].id, score),
    (i) => adjust?.onOpen(AREAS[i].id),
  );
  const target = list(scores);
  const shown = useSettled(target, grow, held);
  const scored = target.some(Boolean);
  const summary = scored
    ? AREAS.map((a) => `${a.label} ${scores[a.id] ?? 'not scored'}`).join(', ')
    : 'nothing filled in yet';

  return (
    <div className={`wheel relative aspect-square ${className}`}>
      <svg
        ref={svg}
        viewBox={mini ? '62 62 476 476' : `0 0 ${size} ${size}`}
        className={`block size-full overflow-visible select-none ${adjust ? 'draggable' : ''}`}
        role={adjust ? 'group' : 'img'}
        aria-label={adjust ? 'Your wheel. Drag a slice, or use the arrow keys.' : `${name ? `${name}: ` : ''}${summary}`}
        {...(adjust && handlers)}
      >
        {!mini && <Folds />}
        {!mini && (
          <defs>
            <radialGradient id="wheel-lift" gradientUnits="userSpaceOnUse" cx={c} cy={c + 8} r={rim + 26}>
              <stop offset="0.86" stopColor="#5a3a1a" stopOpacity="0.1" />
              <stop offset="1" stopColor="#5a3a1a" stopOpacity="0" />
            </radialGradient>
          </defs>
        )}
        {!mini && <circle cx={c} cy={c + 8} r={rim + 26} fill="url(#wheel-lift)" />}
        <circle cx={c} cy={c} r={rim} fill="var(--rim)" />
        <circle cx={c} cy={c} r={plate} fill="var(--plate)" />

        {!mini && <Shadow paths={shown.map((v, i) => slicePath(i, v))} />}
        {shown.map((v, i) => <Slice key={i} index={i} color={AREAS[i].id} d={slicePath(i, v)} score={v} detailed={!mini} />)}

        {[0, 120, 240].map((deg) => {
          const [x, y] = polar(plate, deg);
          return <line key={deg} x1={c} y1={c} x2={x.toFixed(2)} y2={y.toFixed(2)} stroke="var(--line)" strokeWidth={mini ? 5 : 3} />;
        })}
        {outline && list(outline).map((v, i) => <Dashed key={i} d={slicePath(i, v)} />)}
        <circle cx={c} cy={c} r={mini ? 12 : 9} fill="var(--line)" />

        {!mini &&
          AREAS.map((a, i) => (
            <g key={a.id} aria-hidden="true">
              <path id={`${id}${a.id}`} d={labelPath(i)} fill="none" />
              <text className="wheel-label" opacity={current && current !== a.id ? 0.62 : 1}>
                <textPath href={`#${id}${a.id}`} startOffset="50%" textAnchor="middle">{a.label}</textPath>
              </text>
            </g>
          ))}
        {!mini &&
          numbers &&
          !outline &&
          shown.map((v, i) =>
            target[i] && v >= 0.6 ? (
              <Handwritten key={i} at={scorePosition(i, v)} tilt={[6, 9, 5, -4, 3, -8, -6, -9, -4][i]} color={v < 9 ? undefined : AREAS[i].id === 'money' ? '#fff' : '#1c1a18'}>
                {target[i]}
              </Handwritten>
            ) : null,
          )}

        {adjust &&
          AREAS.map((a, i) => (
            <SliderSlice
              key={a.id} label={a.label} score={scores[a.id] ?? null} d={wedge(i)}
              onScore={(score) => adjust.onScore(a.id, score)} onOpen={() => adjust.onOpen(a.id)}
            />
          ))}
      </svg>
      {!mini && <div className="wheel-grain" />}
    </div>
  );
}

/** The grain only covers the slice itself: the tip, then the arc from 160 to 200 degrees, in percent of the box. */
const GRAIN_CLIP = `polygon(50% 5.17%, ${Array.from({ length: 9 }, (_, i) => {
  const [x, y] = polar(plate, 160 + i * 5);
  return `${(((x - 205) / 190) * 100).toFixed(2)}% ${(((y - 285) / 290) * 100).toFixed(2)}%`;
}).join(', ')})`;

export type JoyProps = {
  score: number | null;
  outline?: number | null;
  mini?: boolean;
  /** Grows from its tip after the wheel, which needs about a second. */
  grow?: boolean;
  adjust?: Adjust;
  name?: string;
  className?: string;
};

/** The tenth area: a slice of its own, drawn in the wheel's own coordinates and scale. */
export function JoySlice({ score, outline, mini = false, grow = false, adjust, name, className = '' }: JoyProps) {
  const { svg, held, handlers } = useDrag(() => 0, (_, s) => adjust?.onScore('joy', s), () => adjust?.onOpen('joy'), joyScoreAt);
  const [shown] = useSettled([score ?? 0], grow, held, grow ? 900 : 0);
  const inside = shown >= 9;
  return (
    // While adjusting, the touch area is wider than the slice, which is narrow on a phone.
    <div className={`joy flex justify-center ${adjust ? 'draggable min-w-32' : ''} ${className}`} {...(adjust && handlers)}>
      <div className="joy-slice relative">
        <svg
          ref={svg} viewBox={mini ? '215 285 170 255' : JOY_VIEWBOX} className="block w-full overflow-visible select-none"
          role={adjust ? 'group' : 'img'}
          aria-label={adjust ? 'Your Joy slice' : `${name ? `${name}: ` : ''}Joy ${score ?? 'not scored'}`}
        >
          {!mini && <Folds />}
          {!mini && <path d={joyWedge(rim)} fill="#5a3a1a" stroke="#5a3a1a" strokeWidth="9" strokeLinejoin="round" opacity="0.05" transform="translate(0 5)" />}
          <path d={joyWedge(rim)} fill="var(--rim)" />
          <path d={joyWedge(plate)} fill="var(--plate)" />
          {!mini && <Shadow paths={[joyPath(shown)]} />}
          <Slice index={4} color="joy" d={joyPath(shown)} score={shown} detailed={!mini} />
          {outline && <Dashed d={joyPath(outline)} />}
          {!mini && <text className="wheel-label" aria-hidden="true" x={JOY_LABEL.x} y={JOY_LABEL.y} textAnchor="middle">Joy</text>}
          {!mini && outline === undefined && score && shown >= 0.6 ? (
            <Handwritten at={joyScorePosition(shown)} tilt={-5} color={inside ? '#fff' : undefined}>{score}</Handwritten>
          ) : null}
          {adjust && (
            <SliderSlice label="Joy" score={score} d={joyWedge(rim)} onScore={(s) => adjust.onScore('joy', s)} onOpen={() => adjust.onOpen('joy')} />
          )}
        </svg>
        {!mini && <div className="joy-grain" style={{ clipPath: GRAIN_CLIP }} />}
      </div>
    </div>
  );
}

/**
 * The wheel with Joy beside it, or below it on phones, both at one scale.
 * `width` is the widest the wheel may be. `joy` is left out where Joy has not arrived yet.
 */
export function WheelAndJoy({ width, joy, arrive = '', ...wheel }: Omit<Props, 'className' | 'mini'> & {
  width: string; joy?: Omit<JoyProps, 'mini' | 'name' | 'adjust'>; arrive?: 'joy-slides' | 'joy-lands' | '';
}) {
  return (
    <div className="pair">
      <div className={`pair-inner ${joy ? 'with-joy' : ''}`} style={{ '--w': width } as CSSProperties}>
        <Wheel {...wheel} />
        {joy && <JoySlice {...joy} name={wheel.name} adjust={wheel.adjust} grow={wheel.grow} className={arrive} />}
      </div>
    </div>
  );
}
