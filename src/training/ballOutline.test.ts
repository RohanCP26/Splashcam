import assert from 'node:assert/strict';
import test from 'node:test';
import { ballOutlinePosition, letterboxContain } from './ballOutline';

test('letterbox contain centers a wide frame in a square view', () => {
  const box = letterboxContain({ width: 160, height: 120 }, { width: 320, height: 320 });
  assert.deepEqual(box, { x: 0, y: 40, width: 320, height: 240, scale: 2 });
});

test('letterbox contain centers a tall frame in a wide view', () => {
  const box = letterboxContain({ width: 120, height: 160 }, { width: 300, height: 200 });
  assert.deepEqual(box, { x: 75, y: 0, width: 150, height: 200, scale: 1.25 });
});

test('the outline maps the ball into the letterboxed preview', () => {
  const outline = ballOutlinePosition(
    { width: 160, height: 120 },
    { width: 320, height: 320 },
    { cx: 0.25, cy: 0.5, radiusPx: 10 },
  );
  assert.deepEqual(outline, { cx: 80, cy: 160, radius: 20 });
});

test('an exact fit places the ball on the view with no bars', () => {
  const outline = ballOutlinePosition(
    { width: 100, height: 200 },
    { width: 100, height: 200 },
    { cx: 0, cy: 1, radiusPx: 4 },
  );
  assert.deepEqual(outline, { cx: 0, cy: 200, radius: 4 });
});

test('a missing frame, view, or ball does not invent an outline', () => {
  const frame = { width: 160, height: 120 };
  const view = { width: 320, height: 240 };
  const ball = { cx: 0.5, cy: 0.5, radiusPx: 12 };
  assert.equal(ballOutlinePosition(null, view, ball), null);
  assert.equal(ballOutlinePosition(frame, null, ball), null);
  assert.equal(ballOutlinePosition(frame, { width: 0, height: 240 }, ball), null);
  assert.equal(ballOutlinePosition(frame, view, null), null);
  assert.equal(ballOutlinePosition(frame, view, { cx: 0.5, cy: 0.5, radiusPx: 0 }), null);
  assert.equal(letterboxContain({ width: 0, height: 120 }, view), null);
});
