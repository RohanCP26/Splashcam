import assert from 'node:assert/strict';
import test from 'node:test';
import { applyModeShot, armChance, initialMode, tickMode } from './gameModes';
import { buildShot, flipShotResult, recomputeSession } from './shots';
import type { Session } from './types';
import type { ShotEvent } from '../detection/ShotDetector';

function event(result: 'make' | 'miss', extra?: Partial<ShotEvent>): ShotEvent {
  return {
    timestampMs: 1000,
    result,
    distanceZone: 'mid',
    distanceFeet: 15,
    arcDegrees: 48,
    releaseConsistency: 70,
    swish: false,
    bank: false,
    trick: false,
    courtX: 0.5,
    courtY: 0.4,
    releaseTimestampMs: 1000,
    netTimestampMs: 1700,
    ...extra,
  };
}

test('free shoot tracks streak', () => {
  let state = initialMode('free_shoot', 0);
  state = applyModeShot(state, event('make'), 1000).state;
  state = applyModeShot(state, event('make'), 2000).state;
  assert.equal(state.streak, 2);
  state = applyModeShot(state, event('miss'), 3000).state;
  assert.equal(state.streak, 0);
  assert.equal(state.bestStreak, 2);
  assert.equal(state.makes, 2);
  assert.equal(state.attempts, 3);
});

test('around the world advances, and a missed chance restarts', () => {
  let state = initialMode('around_the_world', 0);
  state = applyModeShot(state, event('make'), 1000).state;
  assert.equal(state.atwIndex, 1);
  state = applyModeShot(state, event('miss'), 2000).state;
  assert.equal(state.atwIndex, 1);
  state = armChance(state);
  assert.equal(state.atwChanceArmed, true);
  state = applyModeShot(state, event('miss'), 3000).state;
  assert.equal(state.atwIndex, 0);
  assert.equal(state.atwChanceArmed, false);
});

test('around the world completes after every spot', () => {
  let state = initialMode('around_the_world', 0);
  for (let i = 0; i < 7; i += 1) state = applyModeShot(state, event('make'), i * 1000).state;
  assert.equal(state.status, 'complete');
});

test('HORSE spells out on misses', () => {
  let state = initialMode('horse', 0);
  for (let i = 0; i < 4; i += 1) state = applyModeShot(state, event('miss'), i * 1000).state;
  assert.equal(state.letters, 4);
  assert.equal(state.status, 'playing');
  state = applyModeShot(state, event('miss'), 5000).state;
  assert.equal(state.status, 'complete');
});

test('timed make inside two seconds is a buzzer', () => {
  const started = 0;
  let state = initialMode('timed', started);
  state = tickMode(state, 58_500);
  const applied = applyModeShot(state, event('make'), 58_500);
  assert.equal(applied.buzzerEligible, true);
});

test('three-point money ball is worth two and the contest ends after 25 shots', () => {
  let state = initialMode('three_point', 0);
  let points = 0;
  for (let i = 0; i < 25; i += 1) {
    const applied = applyModeShot(state, event('make'), i * 1000);
    state = applied.state;
    points += applied.pointsAwarded;
  }
  assert.equal(points, 30);
  assert.equal(state.points, 30);
  assert.equal(state.status, 'complete');
});

test('flipping a shot recomputes the streak', () => {
  const session: Session = {
    id: 's1',
    userId: 'u1',
    mode: 'free_shoot',
    startedAt: new Date(0).toISOString(),
    endedAt: new Date(1000).toISOString(),
    durationMs: 1000,
    shots: [],
    makes: 0,
    attempts: 0,
    longestStreak: 0,
    points: 0,
    letters: 0,
    completed: true,
    videoUri: null,
  };
  const make = buildShot({
    sessionId: 's1',
    index: 0,
    recordedAt: session.startedAt,
    event: event('make'),
    zone: 'mid',
    distanceFeet: 15,
    courtX: 0.5,
    courtY: 0.4,
    buzzerEligible: false,
    pointsAwarded: 1,
    videoUri: null,
  });
  const miss = buildShot({
    sessionId: 's1',
    index: 1,
    recordedAt: session.startedAt,
    event: event('make', { timestampMs: 2000 }),
    zone: 'mid',
    distanceFeet: 15,
    courtX: 0.4,
    courtY: 0.4,
    buzzerEligible: false,
    pointsAwarded: 1,
    videoUri: null,
  });
  const scored = recomputeSession({ ...session, shots: [make, miss] });
  assert.equal(scored.longestStreak, 2);
  const flipped = flipShotResult(scored, miss.id);
  assert.equal(flipped.shots[1].result, 'miss');
  assert.equal(flipped.shots[1].corrected, true);
  assert.equal(flipped.longestStreak, 1);
  assert.equal(flipped.makes, 1);
});
