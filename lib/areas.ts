import type { CheckIn } from './schema.ts';
import { AREAS, type AreaId } from './wheel.ts';

/** Joy is a slice of its own, not a tenth one on the wheel, so it is kept out of AreaId. */
export type FocusArea = AreaId | 'joy';
export const ALL_AREAS: readonly { id: FocusArea; label: string }[] = [...AREAS, { id: 'joy', label: 'Joy' }];

/** Null when a check-in from before Joy has no score for it. */
export const ratingOf = (checkIn: CheckIn, id: FocusArea) => (id === 'joy' ? checkIn.joy : checkIn.areas[id]);
