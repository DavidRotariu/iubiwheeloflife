'use client';

import { useEffect, useRef, useState } from 'react';
import { weekStart } from '@/lib/text';

export type Series = { label: string; color: string; values: (number | null)[]; mark?: 'circle' | 'square' | 'diamond' | 'triangle' | 'down' };

const MARKS = {
  circle: 'M-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0Z',
  square: 'M-4-4h8v8h-8Z',
  diamond: 'M0-5.5 5.5 0 0 5.5-5.5 0Z',
  triangle: 'M0-5.5 5 4h-10Z',
  down: 'M0 5.5 5-4h-10Z',
};

/** Draws in real pixels, so text and lines keep their size on every screen. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Lines on the 1 to 10 scale. A week without a check-in breaks the line. */
export function Lines({ weeks, series, height, summary, small = false, labels = false }: {
  weeks: string[]; series: Series[]; height: number; summary: string;
  /** No axis. */ small?: boolean;
  /** Writes each line's name at its end. */ labels?: boolean;
}) {
  const [ref, width] = useWidth();
  const pad = small ? { l: 6, r: 6, t: 6, b: 6 } : { l: 26, r: labels ? 118 : 10, t: 10, b: 28 };
  const x = (i: number) => pad.l + (weeks.length > 1 ? i / (weeks.length - 1) : 0.5) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + ((10 - v) / 9) * (height - pad.t - pad.b);
  const crowded = weeks.length > 26;

  const ends = series.flatMap((s) => {
    const i = s.values.findLastIndex((v) => v !== null);
    return i < 0 ? [] : [{ s, x: x(i), y: y(s.values[i]!), at: y(s.values[i]!) }];
  }).sort((a, b) => a.y - b.y);
  // Keeps the names from covering each other: push down, then back up from the bottom.
  ends.forEach((e, i) => { if (i) e.at = Math.max(e.at, ends[i - 1].at + 20); });
  for (let i = ends.length - 1, limit = height - pad.b; i >= 0; i--, limit -= 20) ends[i].at = Math.min(ends[i].at, limit);

  return (
    <div ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={summary} className="block">
          {(small ? [1, 10] : [1, 4, 7, 10]).map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke="var(--rule)" />
              {!small && <text x={0} y={y(v)} dy="0.35em" fontSize="14" fill="var(--muted)">{v}</text>}
            </g>
          ))}
          {!small && (
            <g fontSize="14" fill="var(--muted)">
              <text x={x(0)} y={height - 5} textAnchor={weeks.length > 1 ? 'start' : 'middle'}>{weekStart(weeks[0])}</text>
              {weeks.length > 1 && <text x={x(weeks.length - 1)} y={height - 5} textAnchor="end">{weekStart(weeks[weeks.length - 1])}</text>}
            </g>
          )}
          {series.map((s) => {
            const last = s.values.findLastIndex((v) => v !== null);
            let d = '';
            s.values.forEach((v, i) => { if (v !== null) d += `${i && s.values[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; });
            return (
              <g key={s.label} style={{ color: s.color }}>
                <path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                {s.values.map((v, i) => {
                  const alone = v !== null && s.values[i - 1] == null && s.values[i + 1] == null;
                  if (v === null || !(i === last || alone || (!small && !crowded))) return null;
                  return <path key={i} d={MARKS[s.mark ?? 'circle']} transform={`translate(${x(i)} ${y(v)})`} fill="currentColor" stroke="var(--bg)" strokeWidth="1.5" />;
                })}
              </g>
            );
          })}
          {labels && ends.map((e) => (
            <g key={e.s.label}>
              <path d={`M${e.x + 7} ${e.y}L${width - pad.r + 12} ${e.at}`} stroke="var(--muted)" strokeDasharray="2 3" fill="none" />
              <path d={MARKS[e.s.mark ?? 'circle']} transform={`translate(${width - pad.r + 18} ${e.at})`} fill={e.s.color} />
              <text x={width - pad.r + 27} y={e.at} dy="0.35em" fontSize="14" fontWeight="600" fill="var(--ink)">{e.s.label}</text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
