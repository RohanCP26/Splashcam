import type { ShotResult } from './types';

/** Shots released at this distance or closer score two. Anything farther scores three. */
export const TWO_POINT_MAX_FEET = 4;

export function pointsForDistance(distanceFeet: number): 2 | 3 {
  return distanceFeet <= TWO_POINT_MAX_FEET ? 2 : 3;
}

export function pointsAwardedForShot(distanceFeet: number, result: ShotResult): number {
  if (result !== 'make') return 0;
  return pointsForDistance(distanceFeet);
}
