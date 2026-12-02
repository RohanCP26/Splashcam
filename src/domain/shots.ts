import { createId } from './id';
import type { GameMode, Session, Shot, ShotResult, ShotTag } from './types';
import type { ShotEvent } from '../detection/ShotDetector';
import { isLongRange } from './zones';

const HIGHLIGHT_TAGS: ShotTag[] = ['swish', 'long_range', 'buzzer_beater', 'bank', 'trick'];

export function deriveTags(shot: Pick<Shot, 'result' | 'distanceZone' | 'distanceFeet' | 'marks' | 'buzzerEligible' | 'trickDifficulty'>): ShotTag[] {
  const tags: ShotTag[] = [];
  if (shot.result !== 'make') return tags;
  if (shot.marks.swish) tags.push('swish');
  if (isLongRange(shot.distanceZone, shot.distanceFeet)) tags.push('long_range');
  if (shot.marks.bank) tags.push('bank');
  if (shot.buzzerEligible) tags.push('buzzer_beater');
  if (shot.marks.trick || shot.trickDifficulty) tags.push('trick');
  return tags;
}

export function isHighlight(shot: Shot): boolean {
  return shot.result === 'make' && shot.tags.some((tag) => HIGHLIGHT_TAGS.includes(tag));
}

export function buildShot(input: {
  sessionId: string;
  index: number;
  recordedAt: string;
  event: ShotEvent;
  zone: Shot['distanceZone'];
  distanceFeet: number;
  courtX: number;
  courtY: number;
  buzzerEligible: boolean;
  pointsAwarded: number;
  videoUri: string | null;
}): Shot {
  const timestampMs = Math.max(0, Math.round(input.event.timestampMs));
  const release = Math.max(0, Math.round(input.event.releaseTimestampMs));
  const net = Math.max(release, Math.round(input.event.netTimestampMs));
  const shot: Shot = {
    id: createId('shot'),
    sessionId: input.sessionId,
    index: input.index,
    timestampMs,
    recordedAt: input.recordedAt,
    distanceZone: input.zone,
    distanceFeet: input.distanceFeet,
    result: input.event.result,
    arcDegrees: round1(input.event.arcDegrees),
    releaseConsistency: clamp(Math.round(input.event.releaseConsistency), 0, 100),
    tags: [],
    marks: {
      swish: input.event.swish,
      bank: input.event.bank,
      trick: input.event.trick,
    },
    buzzerEligible: input.buzzerEligible,
    pointsAwarded: input.pointsAwarded,
    courtX: input.courtX,
    courtY: input.courtY,
    videoSegment: {
      uri: input.videoUri,
      startMs: Math.max(0, timestampMs - 1200),
      endMs: timestampMs + 900,
    },
    slowMo: {
      startMs: release,
      endMs: net,
      playbackRate: 0.5,
    },
    corrected: false,
  };
  shot.tags = deriveTags(shot);
  return shot;
}

export function recomputeSession(session: Session): Session {
  let streak = 0;
  let longest = 0;
  let makes = 0;
  let points = 0;
  const shots = session.shots.map((shot, index) => {
    const tags = deriveTags(shot);
    if (shot.result === 'make') {
      makes += 1;
      streak += 1;
      longest = Math.max(longest, streak);
      points += shot.pointsAwarded;
    } else {
      streak = 0;
    }
    return { ...shot, index, tags };
  });
  const letters = session.mode === 'horse' ? Math.min(5, shots.filter((shot) => shot.result === 'miss').length) : 0;
  return {
    ...session,
    shots,
    makes,
    attempts: shots.length,
    longestStreak: longest,
    points: session.mode === 'three_point' ? points : makes,
    letters,
  };
}

export function flipShotResult(session: Session, shotId: string): Session {
  const shots = session.shots.map((shot) => {
    if (shot.id !== shotId) return shot;
    const result: ShotResult = shot.result === 'make' ? 'miss' : 'make';
    const pointsAwarded = pointsForFlip(session.mode, shot, result);
    return { ...shot, result, pointsAwarded, corrected: true };
  });
  return recomputeSession({ ...session, shots });
}

export function setTrickDifficulty(session: Session, shotId: string, difficulty: number | null): Session {
  const shots = session.shots.map((shot) => {
    if (shot.id !== shotId || shot.result !== 'make') return shot;
    if (difficulty === null) {
      const { trickDifficulty: _removed, ...rest } = shot;
      return { ...rest, marks: { ...shot.marks, trick: false } };
    }
    const clamped = clamp(Math.round(difficulty), 1, 5);
    return { ...shot, trickDifficulty: clamped, marks: { ...shot.marks, trick: true } };
  });
  return recomputeSession({ ...session, shots });
}

function pointsForFlip(mode: GameMode, shot: Shot, result: Shot['result']): number {
  if (mode !== 'three_point' || result !== 'make') return result === 'make' ? 1 : 0;
  return shot.pointsAwarded > 0 ? shot.pointsAwarded : 1;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
