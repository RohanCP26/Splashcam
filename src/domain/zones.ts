import type { DistanceZone, GameMode } from './types';

export const ZONE_ORDER: DistanceZone[] = ['paint', 'short', 'mid', 'three', 'deep'];

export const ZONE_LABEL: Record<DistanceZone, string> = {
  paint: 'Paint',
  short: 'Short',
  mid: 'Midrange',
  three: 'Three',
  deep: 'Deep',
};

export interface CourtSpot {
  id: string;
  label: string;
  zone: DistanceZone;
  courtX: number;
  courtY: number;
  distanceFeet: number;
}

export const AROUND_THE_WORLD_SPOTS: CourtSpot[] = [
  { id: 'right_corner', label: 'Right corner', zone: 'three', courtX: 0.9, courtY: 0.8, distanceFeet: 22 },
  { id: 'right_wing', label: 'Right wing', zone: 'three', courtX: 0.78, courtY: 0.46, distanceFeet: 23 },
  { id: 'right_elbow', label: 'Right elbow', zone: 'mid', courtX: 0.64, courtY: 0.3, distanceFeet: 16 },
  { id: 'top', label: 'Top of the key', zone: 'mid', courtX: 0.5, courtY: 0.2, distanceFeet: 18 },
  { id: 'left_elbow', label: 'Left elbow', zone: 'mid', courtX: 0.36, courtY: 0.3, distanceFeet: 16 },
  { id: 'left_wing', label: 'Left wing', zone: 'three', courtX: 0.22, courtY: 0.46, distanceFeet: 23 },
  { id: 'left_corner', label: 'Left corner', zone: 'three', courtX: 0.1, courtY: 0.8, distanceFeet: 22 },
];

export const HORSE_SPOTS: CourtSpot[] = AROUND_THE_WORLD_SPOTS;

export const THREE_POINT_RACKS: CourtSpot[] = [
  { id: 'corner_l', label: 'Left corner', zone: 'three', courtX: 0.1, courtY: 0.78, distanceFeet: 22 },
  { id: 'wing_l', label: 'Left wing', zone: 'three', courtX: 0.24, courtY: 0.4, distanceFeet: 23 },
  { id: 'top', label: 'Top of the key', zone: 'three', courtX: 0.5, courtY: 0.18, distanceFeet: 24 },
  { id: 'wing_r', label: 'Right wing', zone: 'three', courtX: 0.76, courtY: 0.4, distanceFeet: 23 },
  { id: 'corner_r', label: 'Right corner', zone: 'three', courtX: 0.9, courtY: 0.78, distanceFeet: 22 },
];

const ZONE_BANDS: Record<DistanceZone, { min: number; max: number; y0: number; y1: number }> = {
  paint: { min: 2, max: 6, y0: 0.78, y1: 0.94 },
  short: { min: 7, max: 12, y0: 0.62, y1: 0.8 },
  mid: { min: 13, max: 20, y0: 0.38, y1: 0.64 },
  three: { min: 22, max: 25, y0: 0.2, y1: 0.48 },
  deep: { min: 26, max: 32, y0: 0.06, y1: 0.24 },
};

export function randomCourtPoint(
  zone: DistanceZone,
  rng: () => number,
): { courtX: number; courtY: number; distanceFeet: number } {
  const band = ZONE_BANDS[zone];
  const feet = Math.round(band.min + rng() * (band.max - band.min));
  return {
    courtX: roundCourt(0.16 + rng() * 0.68),
    courtY: roundCourt(band.y0 + rng() * (band.y1 - band.y0)),
    distanceFeet: feet,
  };
}

export function pickZone(rng: () => number): DistanceZone {
  const roll = rng();
  if (roll < 0.14) return 'paint';
  if (roll < 0.34) return 'short';
  if (roll < 0.62) return 'mid';
  if (roll < 0.86) return 'three';
  return 'deep';
}

export function isLongRange(zone: DistanceZone, feet: number): boolean {
  return zone === 'deep' || feet >= 26;
}

export function zoneForFeet(feet: number): DistanceZone {
  if (feet <= 6) return 'paint';
  if (feet <= 12) return 'short';
  if (feet <= 21) return 'mid';
  if (feet <= 25) return 'three';
  return 'deep';
}

/** Maps a measured release onto the chart. The hoop sits at the bottom, so closer shots have a higher courtY. */
export function courtPointForFeet(cx: number, feet: number): { courtX: number; courtY: number } {
  const courtX = roundCourt(clamp(cx, 0.05, 0.95));
  const along = clamp(feet, 0, 32) / 32;
  const courtY = roundCourt(clamp(0.94 - along * 0.86, 0.06, 0.94));
  return { courtX, courtY };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const MODE_META: { id: GameMode; label: string; short: string; blurb: string }[] = [
  { id: 'free_shoot', label: 'Free Shoot', short: 'Free', blurb: 'Shoot as long as you want.' },
  {
    id: 'around_the_world',
    label: 'Around the World',
    short: 'World',
    blurb: 'Seven spots. Make to move on. Arm a chance if you want to risk it.',
  },
  { id: 'horse', label: 'HORSE', short: 'HORSE', blurb: 'Miss the called spot and take a letter.' },
  { id: 'timed', label: 'Timed', short: 'Timed', blurb: 'Sixty seconds. Stack makes.' },
  {
    id: 'three_point',
    label: '3-Point Contest',
    short: '3-Point',
    blurb: 'Five racks, five balls. The last ball of each rack is worth two.',
  },
  {
    id: 'head_to_head',
    label: 'Head-to-Head',
    short: 'H2H',
    blurb: 'Sixty-second rounds on this phone. Live sync is stubbed.',
  },
];

export function modeLabel(mode: GameMode): string {
  return MODE_META.find((item) => item.id === mode)?.label ?? mode;
}

function roundCourt(value: number): number {
  return Math.round(value * 1000) / 1000;
}
