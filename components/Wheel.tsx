'use client';

import { memo, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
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

const Slice = memo(function Slice({ index, score, detailed }: { index: number; score: number; detailed: boolean }) {
  const d = slicePath(index, score);
  return (
    <>
      <path d={d} fill={`var(--${AREAS[index].id})`} stroke={detailed ? 'var(--tear)' : 'none'} strokeWidth="1.2" />
      {detailed && (
        <>
          <path d={folds(index, score, 'light')} fill="url(#wheel-fold-light)" />
          <path d={folds(index, score, 'dark')} fill="url(#wheel-fold-dark)" />
        </>
      )}
    </>
  );
});

const settle = (p: number) => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;

/** Moves the drawn slices softly towards their scores. While a slice is dragged it follows the finger. */
function useSettled(target: number[], grow: boolean, held: { index: number; value: number } | null) {
  const [shown, setShown] = useState(() => (grow ? target.map(() => 0) : target));
  const latest = useRef(shown);
  const goal = target.join();
  const holding = held !== null;

  useEffect(() => {
    if (holding) return;
    const to = goal.split(',').map(Number);
    const from = latest.current;
    if (from.join() === goal) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stagger = from.every((v) => v === 0) ? 55 : 0;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      let done = true;
      latest.current = to.map((end, i) => {
        const p = still ? 1 : Math.min(1, Math.max(0, (now - start - i * stagger) / 520));
        if (p < 1) done = false;
        return p === 1 ? end : Math.max(0, from[i] + (end - from[i]) * settle(p));
      });
      setShown(latest.current);
      if (!done) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [goal, holding]);

  // So that letting go settles from where the finger was.
  useEffect(() => {
    if (held) latest.current = latest.current.map((v, i) => (i === held.index ? held.value : v));
  }, [held]);

  return held ? shown.map((v, i) => (i === held.index ? held.value : v)) : shown;
}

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
  adjust?: { onScore: (area: AreaId, score: number) => void; onOpen: (area: AreaId) => void };
  className?: string;
};

export function Wheel({ scores, outline, mini = false, grow = false, numbers = true, current, name, adjust, className = '' }: Props) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const press = useRef<{ index: number; x: number; y: number; moved: boolean } | null>(null);
  const [held, setHeld] = useState<{ index: number; value: number } | null>(null);
  const target = list(scores);
  const shown = useSettled(target, grow, held);
  const scored = target.some(Boolean);
  const summary = scored
    ? AREAS.map((a) => `${a.label} ${scores[a.id] ?? 'not scored'}`).join(', ')
    : 'nothing filled in yet';

  function toViewBox(e: PointerEvent) {
    const matrix = svg.current?.getScreenCTM()?.inverse();
    return matrix ? new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix) : null;
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    const p = toViewBox(e);
    if (press.current || !p || Math.hypot(p.x - c, p.y - c) > rim + 12) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { index: areaIndexAt(p.x, p.y), x: e.clientX, y: e.clientY, moved: false };
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    const start = press.current;
    if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    start.moved = true;
    const p = toViewBox(e);
    if (!p) return;
    const value = Math.max(1, Math.min(10, (Math.hypot(p.x - c, p.y - c) / plate) * 10));
    setHeld({ index: start.index, value });
    const score = scoreAt(p.x, p.y);
    if (score !== target[start.index]) adjust?.onScore(AREAS[start.index].id, score);
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    const start = press.current;
    if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    press.current = null;
    setHeld(null);
    if (!start.moved && e.type === 'pointerup') adjust?.onOpen(AREAS[start.index].id);
  }
  function key(e: KeyboardEvent, area: AreaId) {
    const now = scores[area] ?? 0;
    const next = { ArrowUp: now + 1, ArrowRight: now + 1, ArrowDown: now - 1, ArrowLeft: now - 1, Home: 1, End: 10 }[e.key];
    if (next !== undefined) adjust?.onScore(area, Math.max(1, Math.min(10, next)));
    else if (e.key === 'Enter' || e.key === ' ') adjust?.onOpen(area);
    else return;
    e.preventDefault();
  }

  return (
    <div className={`wheel relative aspect-square ${className}`}>
      <svg
        ref={svg}
        viewBox={mini ? '62 62 476 476' : `0 0 ${size} ${size}`}
        className={`block size-full overflow-visible select-none ${adjust ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
        role={adjust ? 'group' : 'img'}
        aria-label={adjust ? 'Your wheel. Drag a slice, or use the arrow keys.' : `${name ? `${name}: ` : ''}${summary}`}
        {...(adjust && { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up })}
      >
        {!mini && (
          <defs>
            <radialGradient id="wheel-fold-light" gradientUnits="userSpaceOnUse" cx={c} cy={c} r={plate}>
              <stop offset="0" stopColor="#fff" stopOpacity="0.24" />
              <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
            </radialGradient>
            <radialGradient id="wheel-fold-dark" gradientUnits="userSpaceOnUse" cx={c} cy={c} r={plate}>
              <stop offset="0" stopColor="#40160a" stopOpacity="0.16" />
              <stop offset="1" stopColor="#40160a" stopOpacity="0.03" />
            </radialGradient>
            <radialGradient id="wheel-lift" gradientUnits="userSpaceOnUse" cx={c} cy={c + 8} r={rim + 26}>
              <stop offset="0.86" stopColor="#5a3a1a" stopOpacity="0.1" />
              <stop offset="1" stopColor="#5a3a1a" stopOpacity="0" />
            </radialGradient>
          </defs>
        )}
        {!mini && <circle cx={c} cy={c + 8} r={rim + 26} fill="url(#wheel-lift)" />}
        <circle cx={c} cy={c} r={rim} fill="var(--rim)" />
        <circle cx={c} cy={c} r={plate} fill="var(--plate)" />

        {!mini && (
          <g fill="#4a2a10" stroke="#4a2a10" strokeLinejoin="round" transform="translate(0 2.5)">
            {[2, 6, 11].map((width) => (
              <g key={width} opacity="0.055" strokeWidth={width}>
                {shown.map((s, i) => <path key={i} d={slicePath(i, s)} />)}
              </g>
            ))}
          </g>
        )}
        {shown.map((s, i) => <Slice key={i} index={i} score={s} detailed={!mini} />)}

        {[0, 120, 240].map((deg) => {
          const [x, y] = polar(plate, deg);
          return <line key={deg} x1={c} y1={c} x2={x.toFixed(2)} y2={y.toFixed(2)} stroke="var(--line)" strokeWidth={mini ? 5 : 3} />;
        })}
        {outline &&
          list(outline).map((s, i) => (
            <path key={i} d={slicePath(i, s)} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeDasharray="7 6" strokeLinejoin="round" />
          ))}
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
          shown.map((s, i) => {
            if (!target[i] || s < 0.6) return null;
            const [x, y] = scorePosition(i, s);
            const inside = s >= 9;
            const tilt = [6, 9, 5, -4, 3, -8, -6, -9, -4][i];
            return (
              <text
                key={i}
                aria-hidden="true"
                className="wheel-score"
                textAnchor="middle"
                dominantBaseline="central"
                transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt})`}
                style={inside ? { fill: AREAS[i].id === 'money' ? '#fff' : '#1c1a18' } : undefined}
              >
                {target[i]}
              </text>
            );
          })}

        {adjust &&
          AREAS.map((a, i) => (
            <g
              key={a.id}
              role="slider"
              tabIndex={0}
              aria-label={a.label}
              aria-valuemin={1}
              aria-valuemax={10}
              aria-valuenow={scores[a.id] ?? 1}
              aria-valuetext={scores[a.id] ? undefined : 'Not scored yet'}
              onKeyDown={(e) => key(e, a.id)}
            >
              <path className="focus-ring" d={wedge(i)} fill="transparent" strokeWidth="4" strokeLinejoin="round" />
            </g>
          ))}
      </svg>
      {!mini && <div className="wheel-grain" />}
    </div>
  );
}
