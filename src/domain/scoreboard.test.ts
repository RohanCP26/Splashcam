import assert from 'node:assert/strict';
import test from 'node:test';
import { buildShot, flipShotResult, recomputeSession } from './shots';
import { pointsAwardedForShot, pointsForDistance } from './scoreboard';
import type { Session } from './types';
import type { ShotEvent } from '../detection/ShotDetector';
import { courtPointForFeet, zoneForFeet } from './zones';

test('inside four feet scores two and outside scores three', () => {
  assert.equal(pointsForDistance(0.5), 2);
  assert.equal(pointsForDistance(4), 2);
  assert.equal(pointsForDistance(4.1), 3);
  assert.equal(pointsAwardedForShot(4, 'make'), 2);
  assert.equal(pointsAwardedForShot(12, 'make'), 3);
  assert.equal(pointsAwardedForShot(2, 'miss'), 0);
});

test('flipping a shot scores it from the measured distance', () => {
  const close = shot(3, 'miss');
  const flippedClose = flipShotResult(recomputeSession({ ...session(), shots: [close] }), close.id);
  assert.equal(flippedClose.shots[0]?.result, 'make');
  assert.equal(flippedClose.shots[0]?.pointsAwarded, 2);
  assert.equal(flippedClose.points, 2);

  const far = shot(15, 'miss');
  const flippedFar = flipShotResult(recomputeSession({ ...session(), shots: [far] }), far.id);
  assert.equal(flippedFar.shots[0]?.pointsAwarded, 3);
  assert.equal(flippedFar.points, 3);
});

test('measured distance lands on the chart zones', () => {
  assert.equal(zoneForFeet(4), 'paint');
  assert.equal(zoneForFeet(10), 'short');
  assert.equal(zoneForFeet(16), 'mid');
  assert.equal(zoneForFeet(23), 'three');
  assert.equal(zoneForFeet(28), 'deep');
  const close = courtPointForFeet(0.5, 2);
  const far = courtPointForFeet(0.5, 24);
  assert.ok(close.courtY > far.courtY);
});

function session(): Session {
  return {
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
}

function shot(feet: number, result: 'make' | 'miss') {
  const event: ShotEvent = {
    timestampMs: 1000,
    result,
    distanceZone: zoneForFeet(feet),
    distanceFeet: feet,
    arcDegrees: 45,
    releaseConsistency: 70,
    swish: false,
    bank: false,
    trick: false,
    courtX: 0.5,
    courtY: 0.4,
    releaseTimestampMs: 800,
    netTimestampMs: 1000,
  };
  return buildShot({
    sessionId: 's1',
    index: 0,
    recordedAt: session().startedAt,
    event,
    zone: event.distanceZone,
    distanceFeet: feet,
    courtX: 0.5,
    courtY: 0.4,
    buzzerEligible: false,
    pointsAwarded: pointsAwardedForShot(feet, result),
    videoUri: null,
  });
}
