// file: lib/joy.ts
import { polar, scoreAt, scorePosition, slicePath, WHEEL } from './wheel';

/** Joy points straight down, which is where slice 4 sits on the wheel. */
const JOY_SLOT = 4;
const JOY_SEED = 10; // its own torn pattern, different from the nine

/** Crops the wheel's coordinates to the Joy slice, with room for its label. */
export const JOY_VIEWBOX = '205 285 190 290';
export const JOY_LABEL = { x: WHEEL.c, y: 562 } as const;

/** Smooth background wedge. Draw WHEEL.rim first, then WHEEL.plate on top. */
export function joyWedge(radius: number): string {
  const [x1, y1] = polar(radius, 160);
  const [x2, y2] = polar(radius, 200);
  return `M${WHEEL.c} ${WHEEL.c}L${x1.toFixed(2)} ${y1.toFixed(2)}A${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z`;
}

export const joyPath = (score: number | null) => slicePath(JOY_SLOT, score, JOY_SEED);
export const joyScorePosition = (score: number) => scorePosition(JOY_SLOT, score);
/** Same distance rule as the wheel, in the same coordinates. */
export const joyScoreAt = scoreAt;
