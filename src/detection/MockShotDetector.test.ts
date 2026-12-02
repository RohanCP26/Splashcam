import assert from 'node:assert/strict';
import test from 'node:test';
import { MockShotDetector } from './MockShotDetector';
import type { ShotEvent } from './ShotDetector';

test('mock detector emits while running and stops cleanly', () => {
  const events: ShotEvent[] = [];
  let tick: (() => void) | null = null;
  let now = 5_000;
  const detector = new MockShotDetector({
    rng: () => 0,
    clock: {
      now: () => now,
      schedule(fn) {
        tick = fn;
        return () => {
          tick = null;
        };
      },
    },
  });
  const stop = detector.onShot((event) => events.push(event));
  detector.setLook({ zone: 'three', courtX: 0.2, courtY: 0.4, distanceFeet: 23 });
  detector.start({ mode: 'three_point', startedAtMs: 1_000 });
  assert.ok(tick);
  tick?.();
  assert.equal(events.length, 1);
  assert.equal(events[0].result, 'make');
  assert.equal(events[0].distanceZone, 'three');
  assert.equal(events[0].distanceFeet, 23);
  assert.equal(events[0].swish, true);
  assert.equal(events[0].timestampMs, 4_000);
  detector.stop();
  tick?.();
  assert.equal(events.length, 1);
  stop();
});

test('without a look the mock picks its own zone', () => {
  const events: ShotEvent[] = [];
  let tick: (() => void) | null = null;
  const detector = new MockShotDetector({
    rng: () => 0.99,
    clock: {
      now: () => 10_000,
      schedule(fn) {
        tick = fn;
        return () => {
          tick = null;
        };
      },
    },
  });
  detector.onShot((event) => events.push(event));
  detector.start({ mode: 'free_shoot', startedAtMs: 0 });
  tick?.();
  assert.equal(events[0].result, 'miss');
  assert.equal(events[0].swish, false);
  assert.ok(events[0].distanceFeet > 0);
  detector.stop();
});
