import assert from 'node:assert/strict';
import test from 'node:test';
import { ballOutlinePosition, coverFrame, trainingCameraLayout } from './ballOutline';

test('cover crops a wide frame on the sides of a square view', () => {
  const box = coverFrame({ width: 200, height: 100 }, { width: 200, height: 200 });
  assert.deepEqual(box, { x: -100, y: 0, width: 400, height: 200, scale: 2 });
});

test('cover crops a tall frame on the top and bottom of a wide view', () => {
  const box = coverFrame({ width: 100, height: 200 }, { width: 300, height: 200 });
  assert.deepEqual(box, { x: 0, y: -200, width: 300, height: 600, scale: 3 });
});

test('the outline maps the ball into the visible crop', () => {
  const outline = ballOutlinePosition(
    { width: 200, height: 100 },
    { width: 200, height: 200 },
    { cx: 0.25, cy: 0.5, radiusPx: 10 },
  );
  assert.deepEqual(outline, { cx: 0, cy: 100, radius: 20 });
});

test('an exact fit places the ball on the view with no crop', () => {
  const outline = ballOutlinePosition(
    { width: 100, height: 200 },
    { width: 100, height: 200 },
    { cx: 0, cy: 1, radiusPx: 4 },
  );
  assert.deepEqual(outline, { cx: 0, cy: 200, radius: 4 });
});

test('camera layout stays fixed while the circle follows the ball', () => {
  const view = { width: 200, height: 200 };
  const frame = { width: 200, height: 100 };
  const left = { cx: 0.25, cy: 0.5, radiusPx: 10 };
  const right = { cx: 0.75, cy: 0.25, radiusPx: 10 };
  const layoutLeft = trainingCameraLayout(frame, left);
  const layoutRight = trainingCameraLayout({ width: 480, height: 640 }, right);

  assert.deepEqual(layoutLeft, layoutRight);
  assert.deepEqual(layoutLeft, { top: 0, right: 0, bottom: 0, left: 0 });
  assert.equal('width' in layoutLeft, false);
  assert.equal('height' in layoutLeft, false);
  assert.equal('aspectRatio' in layoutLeft, false);

  const outlineLeft = ballOutlinePosition(frame, view, left);
  const outlineRight = ballOutlinePosition(frame, view, right);
  assert.deepEqual(outlineLeft, { cx: 0, cy: 100, radius: 20 });
  assert.deepEqual(outlineRight, { cx: 200, cy: 50, radius: 20 });
  assert.equal(view.width, 200);
  assert.equal(view.height, 200);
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
  assert.equal(coverFrame({ width: 0, height: 120 }, view), null);
});
