import { BUZZER_WINDOW_MS, TIMED_ROUND_MS, formatClock } from './clock';
import type { GameMode } from './types';
import type { ShotEvent } from '../detection/ShotDetector';
import { AROUND_THE_WORLD_SPOTS, HORSE_SPOTS, THREE_POINT_RACKS, type CourtSpot } from './zones';

export interface ShotLook {
  zone: CourtSpot['zone'];
  courtX: number;
  courtY: number;
  distanceFeet: number;
  label: string;
}

export interface ModeSnapshot {
  mode: GameMode;
  status: 'playing' | 'complete';
  makes: number;
  attempts: number;
  streak: number;
  bestStreak: number;
  detail: string;
  points: number;
  letters: number;
  atwIndex: number;
  atwChanceArmed: boolean;
  horseSpot: number;
  rackIndex: number;
  rackShot: number;
  startedAtMs: number;
  durationMs: number;
  timeLeftMs: number | null;
}

export interface AppliedShot {
  state: ModeSnapshot;
  buzzerEligible: boolean;
  zone: CourtSpot['zone'];
  courtX: number;
  courtY: number;
  distanceFeet: number;
  pointsAwarded: number;
}

export function initialMode(mode: GameMode, startedAtMs: number): ModeSnapshot {
  const timed = mode === 'timed' || mode === 'head_to_head';
  const state: ModeSnapshot = {
    mode,
    status: 'playing',
    makes: 0,
    attempts: 0,
    streak: 0,
    bestStreak: 0,
    detail: '',
    points: 0,
    letters: 0,
    atwIndex: 0,
    atwChanceArmed: false,
    horseSpot: 0,
    rackIndex: 0,
    rackShot: 0,
    startedAtMs,
    durationMs: timed ? TIMED_ROUND_MS : 0,
    timeLeftMs: timed ? TIMED_ROUND_MS : null,
  };
  state.detail = describe(state);
  return state;
}

export function armChance(state: ModeSnapshot): ModeSnapshot {
  if (state.mode !== 'around_the_world' || state.status !== 'playing') return state;
  const next = { ...state, atwChanceArmed: !state.atwChanceArmed };
  next.detail = describe(next);
  return next;
}

export function tickMode(state: ModeSnapshot, nowMs: number): ModeSnapshot {
  if (state.status === 'complete') return state;
  if (state.mode !== 'timed' && state.mode !== 'head_to_head') return state;
  const left = Math.max(0, state.durationMs - (nowMs - state.startedAtMs));
  const next: ModeSnapshot = {
    ...state,
    timeLeftMs: left,
    status: left <= 0 ? 'complete' : 'playing',
  };
  next.detail = describe(next);
  return next;
}

export function currentLook(state: ModeSnapshot): ShotLook | null {
  if (state.status === 'complete') return null;
  if (state.mode === 'around_the_world') return lookFrom(AROUND_THE_WORLD_SPOTS[state.atwIndex]);
  if (state.mode === 'horse') return lookFrom(HORSE_SPOTS[state.horseSpot]);
  if (state.mode === 'three_point') return lookFrom(THREE_POINT_RACKS[state.rackIndex]);
  return null;
}

export function applyModeShot(state: ModeSnapshot, event: ShotEvent, nowMs: number): AppliedShot {
  const look = currentLook(state);
  const zone = look?.zone ?? event.distanceZone;
  const courtX = look?.courtX ?? event.courtX;
  const courtY = look?.courtY ?? event.courtY;
  const distanceFeet = look?.distanceFeet ?? event.distanceFeet;
  if (state.status === 'complete') {
    return { state, buzzerEligible: false, zone, courtX, courtY, distanceFeet, pointsAwarded: 0 };
  }

  const make = event.result === 'make';
  const next: ModeSnapshot = {
    ...state,
    attempts: state.attempts + 1,
    makes: state.makes + (make ? 1 : 0),
    streak: make ? state.streak + 1 : 0,
    bestStreak: make ? Math.max(state.bestStreak, state.streak + 1) : state.bestStreak,
  };

  let pointsAwarded = 0;
  let buzzerEligible = false;

  if (state.mode === 'around_the_world') {
    if (make) {
      next.atwIndex += 1;
      next.atwChanceArmed = false;
      if (next.atwIndex >= AROUND_THE_WORLD_SPOTS.length) next.status = 'complete';
    } else if (state.atwChanceArmed) {
      next.atwIndex = 0;
      next.atwChanceArmed = false;
    }
  } else if (state.mode === 'horse') {
    if (make) {
      next.horseSpot = (state.horseSpot + 1) % HORSE_SPOTS.length;
    } else {
      next.letters += 1;
      if (next.letters >= 5) next.status = 'complete';
    }
  } else if (state.mode === 'timed' || state.mode === 'head_to_head') {
    const left = Math.max(0, state.durationMs - (nowMs - state.startedAtMs));
    next.timeLeftMs = left;
    buzzerEligible = make && left <= BUZZER_WINDOW_MS;
    if (left <= 0) next.status = 'complete';
  } else if (state.mode === 'three_point') {
    const money = state.rackShot === 4;
    if (make) {
      pointsAwarded = money ? 2 : 1;
      next.points += pointsAwarded;
    }
    let rackShot = state.rackShot + 1;
    let rackIndex = state.rackIndex;
    if (rackShot >= 5) {
      rackShot = 0;
      rackIndex += 1;
    }
    next.rackShot = rackShot;
    next.rackIndex = rackIndex;
    if (rackIndex >= THREE_POINT_RACKS.length) next.status = 'complete';
  } else if (make) {
    next.points += 1;
  }

  if (state.mode !== 'three_point') next.points = next.makes;
  next.detail = describe(next);
  return { state: next, buzzerEligible, zone, courtX, courtY, distanceFeet, pointsAwarded };
}

export function describe(state: ModeSnapshot): string {
  if (state.mode === 'free_shoot') return 'Free shoot';
  if (state.mode === 'around_the_world') {
    if (state.status === 'complete') return 'Around the world';
    const spot = AROUND_THE_WORLD_SPOTS[Math.min(state.atwIndex, AROUND_THE_WORLD_SPOTS.length - 1)];
    const chance = state.atwChanceArmed ? 'Chance · ' : '';
    return `${chance}${spot.label} · ${state.atwIndex + 1}/${AROUND_THE_WORLD_SPOTS.length}`;
  }
  if (state.mode === 'horse') {
    const letters = ['H', 'O', 'R', 'S', 'E'].map((letter, index) => (index < state.letters ? letter : '·')).join('');
    if (state.status === 'complete') return letters;
    const spot = HORSE_SPOTS[state.horseSpot];
    return `${letters} · ${spot.label}`;
  }
  if (state.mode === 'three_point') {
    if (state.status === 'complete') return `${state.points} pts`;
    const rack = THREE_POINT_RACKS[Math.min(state.rackIndex, THREE_POINT_RACKS.length - 1)];
    const money = state.rackShot === 4 ? ' · money ball' : '';
    return `Rack ${state.rackIndex + 1}/${THREE_POINT_RACKS.length} · ${rack.label}${money}`;
  }
  const left = state.timeLeftMs ?? 0;
  if (state.status === 'complete') return 'Time';
  return `${formatClock(left)} left`;
}

function lookFrom(spot: CourtSpot | undefined): ShotLook | null {
  if (!spot) return null;
  return {
    zone: spot.zone,
    courtX: spot.courtX,
    courtY: spot.courtY,
    distanceFeet: spot.distanceFeet,
    label: spot.label,
  };
}
