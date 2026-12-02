import assert from 'node:assert/strict';
import test from 'node:test';
import { encode as encodeJpeg } from '../vendor/jpeg-js';
import { findBall } from './ballTracker';
import { decodeJpegBase64 } from './decodeFrame';
import { diameterPxForDistance, distanceFeetFromDiameter } from './distance';
import { paintFrame } from './paintFrame';

test('distance from diameter is the inverse of diameter from distance', () => {
  const diameter = diameterPxForDistance(10, 640);
  const feet = distanceFeetFromDiameter(diameter, 640);
  assert.ok(Math.abs(feet - 10) < 0.15);
});

test('a larger ball is closer than a smaller ball', () => {
  const far = sighting(18);
  const near = sighting(40);
  assert.ok(far);
  assert.ok(near);
  assert.ok(near.distanceFeet < far.distanceFeet);
  assert.ok(Math.abs(far.cx - 0.5) < 0.04);
  const expected = distanceFeetFromDiameter(36, 480);
  assert.ok(Math.abs(far.distanceFeet - expected) / expected < 0.2);
});

test('a grey ball is found and an orange ball is not', () => {
  const grey = paintFrame({
    width: 320,
    height: 240,
    background: [226, 224, 218],
    circles: [{ cx: 160, cy: 120, radius: 28, color: [104, 104, 108] }],
  });
  const orange = paintFrame({
    width: 320,
    height: 240,
    background: [226, 224, 218],
    circles: [{ cx: 160, cy: 120, radius: 28, color: [220, 96, 24] }],
  });
  const greyBall = findBall(grey);
  assert.ok(greyBall);
  assert.ok(greyBall.confidence > 0.5);
  assert.equal(findBall(orange), null);
});

test('a dark bar and a dark room are not a ball', () => {
  const bar = paintFrame({
    width: 320,
    height: 240,
    background: [220, 220, 216],
    rects: [{ x: 20, y: 100, width: 260, height: 18, color: [18, 18, 18] }],
  });
  const room = paintFrame({
    width: 160,
    height: 120,
    background: [12, 12, 12],
  });
  assert.equal(findBall(bar), null);
  assert.equal(findBall(room), null);
});

test('jpeg frames decode back into pixels', () => {
  const width = 8;
  const height = 8;
  const data = Buffer.alloc(width * height * 4, 255);
  const encoded = encodeJpeg({ width, height, data }, 80);
  const frame = decodeJpegBase64(Buffer.from(encoded.data).toString('base64'), 12);
  assert.ok(frame);
  assert.equal(frame.width, 8);
  assert.equal(frame.height, 8);
  assert.equal(frame.timestampMs, 12);
  assert.equal(decodeJpegBase64('not-a-jpeg', 0), null);
});

function sighting(radius: number) {
  return findBall(
    paintFrame({
      width: 480,
      height: 360,
      background: [214, 210, 204],
      circles: [{ cx: 240, cy: 180, radius, color: [24, 24, 26] }],
    }),
  );
}
