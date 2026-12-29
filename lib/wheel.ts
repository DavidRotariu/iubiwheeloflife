// file: lib/wheel.ts
export const AREAS = [
  { id: 'friends', label: 'Friends', group: 'relationships' },
  { id: 'family', label: 'Family', group: 'relationships' },
  { id: 'romantic', label: 'Romantic', group: 'relationships' },
  { id: 'heart', label: 'Heart', group: 'health' },
  { id: 'mind', label: 'Mind', group: 'health' },
  { id: 'body', label: 'Body', group: 'health' },
  { id: 'growth', label: 'Growth', group: 'work' },
  { id: 'money', label: 'Money', group: 'work' },
  { id: 'mission', label: 'Mission', group: 'work' },
] as const;

export type AreaId = (typeof AREAS)[number]['id'];
export const SLICE_DEG = 360 / AREAS.length;

/** The SVG uses viewBox="0 0 600 600". */
export const WHEEL = { size: 600, c: 300, plate: 219, rim: 232, label: 247 } as const;

const f = (n: number) => n.toFixed(2);

/** Degrees run clockwise from the top. */
export function polar(r: number, deg: number): [number, number] {
  const t = (deg * Math.PI) / 180;
  return [WHEEL.c + r * Math.sin(t), WHEEL.c - r * Math.cos(t)];
}

/** Small seeded generator, so each area always tears in the same way. */
function random(seed: number) {
  let a = (seed * 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Path for one slice with a torn outer edge. A score of 0 or null draws nothing. */
export function slicePath(index: number, score: number | null, seed = index + 1): string {
  if (!score) return '';
  const start = index * SLICE_DEG;
  const r = (Math.min(score, 10) / 10) * WHEEL.plate;
  const rnd = random(seed);
  const steps = 16;
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const inner = i > 0 && i < steps;
    const deg = start + ((i + (inner ? (rnd() - 0.5) * 0.7 : 0)) / steps) * SLICE_DEG;
    const bump = (i % 2 ? 1 : -1) * (1 + rnd() * 2.6) + (rnd() - 0.5) * 3;
    pts.push(polar(Math.min(r + bump, WHEEL.plate), deg));
  }
  let d = `M${WHEEL.c} ${WHEEL.c}L${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    d += `Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  const last = pts[pts.length - 1];
  return `${d}L${f(last[0])} ${f(last[1])}Z`;
}

/** Centre point for the handwritten score. */
export function scorePosition(index: number, score: number): [number, number] {
  const r = (score / 10) * WHEEL.plate;
  return polar(score >= 9 ? r - 30 : r + 21, (index + 0.5) * SLICE_DEG);
}

/**
 * Curve for a <textPath>, used with startOffset="50%" and text-anchor="middle".
 * Labels in the bottom half run the other way, so they read left to right.
 */
export function labelPath(index: number): string {
  const mid = (index + 0.5) * SLICE_DEG;
  const flip = mid > 120 && mid < 240;
  const r = flip ? WHEEL.label + 18 : WHEEL.label;
  const [a, b] = flip ? [mid + 35, mid - 35] : [mid - 35, mid + 35];
  const [x1, y1] = polar(r, a);
  const [x2, y2] = polar(r, b);
  return `M${f(x1)} ${f(y1)}A${r} ${r} 0 0 ${flip ? 0 : 1} ${f(x2)} ${f(y2)}`;
}

/** Which slice is under a point given in viewBox units. */
export function areaIndexAt(x: number, y: number): number {
  const deg = (Math.atan2(x - WHEEL.c, WHEEL.c - y) * 180) / Math.PI;
  return Math.floor(((deg + 360) % 360) / SLICE_DEG) % AREAS.length;
}

/** The score for a point, based on its distance from the centre. */
export function scoreAt(x: number, y: number): number {
  const r = Math.hypot(x - WHEEL.c, y - WHEEL.c);
  return Math.max(1, Math.min(10, Math.round((r / WHEEL.plate) * 10)));
}
