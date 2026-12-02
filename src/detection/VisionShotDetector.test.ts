import assert from 'node:assert/strict';
import test from 'node:test';
import { pointsForDistance } from '../domain/scoreboard';
import { diameterPxForDistance } from '../vision/distance';
import { paintFrame } from '../vision/paintFrame';
import { VisionShotDetector } from './VisionShotDetector';

const WIDTH = 640;
const HEIGHT = 480;

test('a centered approach from outside four feet scores a three', () => {
  const events = run([12, 9.5, 7, 4.8, 3.1], 0.5, [20, 20, 22]);
  assert.equal(events.length, 1);
  const shot = events[0];
  assert.ok(shot);
  assert.equal(shot.result, 'make');
  assert.ok(shot.distanceFeet > 4);
  assert.equal(pointsForDistance(shot.distanceFeet), 3);
  assert.equal(shot.distanceZone === 'paint' || shot.distanceZone === 'short' || shot.distanceZone === 'mid', true);
});

test('a centered approach inside four feet scores a two', () => {
  const events = run([3.2, 2.8, 2.3, 1.9], 0.5, [30, 30, 32]);
  assert.equal(events.length, 1);
  const shot = events[0];
  assert.ok(shot);
  assert.equal(shot.result, 'make');
  assert.ok(shot.distanceFeet <= 4);
  assert.equal(pointsForDistance(shot.distanceFeet), 2);
});

test('an approach that leaves off center is a miss', () => {
  const events = run([12, 9, 6.5, 4.2, 2.8], 0.84, [22, 22, 24]);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.result, 'miss');
  assert.equal(pointsForDistance(events[0]?.distanceFeet ?? 0) === 2 || (events[0]?.distanceFeet ?? 0) > 4, true);
});

test('a ball that does not come toward the camera is not a shot', () => {
  const events = run([8, 8, 8.1, 7.9, 8], 0.5, [40, 40, 42]);
  assert.equal(events.length, 0);
});

test('an orange ball is ignored even when it grows', () => {
  const detector = new VisionShotDetector();
  const events: string[] = [];
  detector.onShot((event) => events.push(event.result));
  detector.start({ mode: 'free_shoot', startedAtMs: 0 });
  [14, 10, 7, 4, 2.4].forEach((feet, index) => {
    detector.pushFrame(frame(index * 150, feet, 0.5, [220, 96, 24]));
  });
  detector.pushFrame(empty((5 * 150)));
  detector.pushFrame(empty(6 * 150));
  assert.equal(events.length, 0);
});

test('a grey ball can be tracked into a make', () => {
  const events = run([11, 8, 5.5, 3.4], 0.48, [108, 108, 112]);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.result, 'make');
});

function run(distances: number[], cx: number, color: [number, number, number]) {
  const detector = new VisionShotDetector();
  const events: { result: 'make' | 'miss'; distanceFeet: number; distanceZone: string }[] = [];
  detector.onShot((event) => {
    events.push({ result: event.result, distanceFeet: event.distanceFeet, distanceZone: event.distanceZone });
  });
  detector.start({ mode: 'free_shoot', startedAtMs: 0 });
  distances.forEach((feet, index) => {
    detector.pushFrame(frame(index * 140, feet, cx, color));
  });
  const after = distances.length * 140;
  detector.pushFrame(empty(after));
  detector.pushFrame(empty(after + 140));
  detector.stop();
  return events;
}

function frame(timestampMs: number, feet: number, cx: number, color: [number, number, number]) {
  const radius = diameterPxForDistance(feet, WIDTH) / 2;
  return paintFrame({
    width: WIDTH,
    height: HEIGHT,
    timestampMs,
    background: [214, 210, 204],
    circles: [{ cx: cx * WIDTH, cy: HEIGHT * 0.58, radius, color }],
  });
}

function empty(timestampMs: number) {
  return paintFrame({
    width: WIDTH,
    height: HEIGHT,
    timestampMs,
    background: [214, 210, 204],
  });
}
