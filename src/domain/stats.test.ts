import assert from 'node:assert/strict';
import test from 'node:test';
import { coachingTips } from './coaching';
import { buildShot } from './shots';
import { summarize } from './stats';
import type { Session } from './types';
import type { ShotEvent } from '../detection/ShotDetector';
import { buildShareSvg } from './share';
import { challengeProgress, dailyChallenges } from './social';

function shot(result: 'make' | 'miss', zone: 'paint' | 'three' | 'deep', feet: number, arc: number, consistency: number) {
  const event: ShotEvent = {
    timestampMs: 1000,
    result,
    distanceZone: zone,
    distanceFeet: feet,
    arcDegrees: arc,
    releaseConsistency: consistency,
    swish: false,
    bank: false,
    trick: false,
    courtX: 0.5,
    courtY: zone === 'paint' ? 0.85 : 0.3,
    releaseTimestampMs: 1000,
    netTimestampMs: 1700,
  };
  return buildShot({
    sessionId: 's',
    index: 0,
    recordedAt: new Date().toISOString(),
    event,
    zone,
    distanceFeet: feet,
    courtX: event.courtX,
    courtY: event.courtY,
    buzzerEligible: false,
    pointsAwarded: result === 'make' ? 1 : 0,
    videoUri: null,
  });
}

function session(partial: Partial<Session> & Pick<Session, 'id' | 'startedAt' | 'shots'>): Session {
  const makes = partial.shots.filter((item) => item.result === 'make').length;
  return {
    userId: 'u1',
    mode: 'free_shoot',
    endedAt: partial.startedAt,
    durationMs: 1000,
    makes,
    attempts: partial.shots.length,
    longestStreak: makes,
    points: makes,
    letters: 0,
    completed: true,
    videoUri: null,
    ...partial,
  };
}

test('percentage by distance and personal records', () => {
  const now = Date.parse('2026-06-10T15:00:00');
  const recent = session({
    id: 'recent',
    startedAt: new Date(now - 86_400_000).toISOString(),
    shots: [
      shot('make', 'paint', 4, 40, 50),
      shot('make', 'paint', 5, 40, 50),
      shot('miss', 'three', 23, 40, 50),
      shot('make', 'deep', 30, 40, 50),
      shot('miss', 'deep', 28, 40, 50),
    ],
    longestStreak: 2,
  });
  const old = session({
    id: 'old',
    startedAt: new Date(now - 20 * 86_400_000).toISOString(),
    shots: [shot('make', 'three', 24, 50, 80), shot('make', 'three', 24, 50, 80)],
  });
  const all = summarize([recent, old], { range: 'all' });
  assert.equal(all.makes, 5);
  assert.equal(all.attempts, 7);
  assert.equal(all.zones.find((zone) => zone.zone === 'paint')?.percentage, 100);
  assert.equal(all.longestMakeFeet, 30);
  const week = summarize([recent, old], { range: 'week', nowMs: now });
  assert.equal(week.attempts, 5);
  assert.equal(week.bestSession?.id, 'recent');
});

test('flat arc and shaky release produce coaching tips', () => {
  const summary = summarize(
    [
      session({
        id: 's',
        startedAt: new Date().toISOString(),
        shots: [
          shot('miss', 'three', 23, 38, 40),
          shot('miss', 'three', 23, 37, 42),
          shot('make', 'three', 23, 39, 41),
          shot('miss', 'three', 24, 38, 44),
          shot('miss', 'three', 22, 36, 40),
          shot('miss', 'three', 23, 38, 42),
          shot('miss', 'three', 23, 37, 40),
          shot('make', 'three', 23, 39, 41),
        ],
        longestStreak: 1,
      }),
    ],
    { range: 'all' },
  );
  const tips = coachingTips(summary).map((tip) => tip.id);
  assert.ok(tips.includes('flat'));
  assert.ok(tips.includes('release'));
  assert.ok(tips.includes('step-in'));
});

test('share card is a vertical 9:16 svg', () => {
  const svg = buildShareSvg({
    title: 'Swish from 24 ft',
    distanceFeet: 24,
    zoneLabel: 'three',
    mode: 'timed',
    arcDegrees: 47,
    makes: 6,
    attempts: 10,
    streak: 3,
    slowMo: true,
  });
  assert.match(svg, /width="1080"/);
  assert.match(svg, /height="1920"/);
  assert.match(svg, /SPLASHCAM/);
  assert.match(svg, /SLOW-MO/);
});

test('daily far-line challenge counts only deep makes in a row', () => {
  const now = new Date('2026-06-10T18:00:00');
  const [far] = dailyChallenges(now);
  assert.equal(far.metric, 'deep_streak');
  const shots = [
    shot('make', 'three', 23, 46, 70),
    shot('make', 'deep', 28, 46, 70),
    shot('miss', 'deep', 27, 46, 70),
    shot('make', 'paint', 4, 46, 70),
  ].map((item, index) => ({ ...item, index }));
  const progress = challengeProgress(
    far,
    [
      session({
        id: 'today',
        startedAt: now.toISOString(),
        shots,
        userId: 'u1',
      }),
    ],
    'u1',
    now,
  );
  assert.equal(progress, 2);
});
