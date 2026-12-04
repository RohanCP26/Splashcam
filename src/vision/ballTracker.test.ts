import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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

test('the Wilson grey band is found on a wood floor', () => {
  const grey = paintFrame({
    width: 320,
    height: 240,
    background: [202, 185, 162],
    circles: [{ cx: 160, cy: 120, radius: 36, color: [131, 128, 118] }],
  });
  const ball = findBall(grey);
  assert.ok(ball);
  assert.ok(Math.abs(ball.cx - 0.5) < 0.04);
  assert.ok(Math.abs(ball.cy - 0.5) < 0.04);
  assert.ok(ball.confidence > 0.5);
});

test('black panels and the grey band form one outline', () => {
  const frame = paintFrame({
    width: 320,
    height: 240,
    background: [202, 185, 162],
    circles: [{ cx: 160, cy: 120, radius: 40, color: [38, 34, 30] }],
  });
  paintBand(frame, 160, 120, 40, 108, 132, [160, 156, 146]);
  const ball = findBall(frame);
  assert.ok(ball);
  assert.ok(Math.abs(ball.cx - 0.5) < 0.05);
  assert.ok(Math.abs(ball.cy - 0.5) < 0.05);
  assert.ok(ball.radiusPx > 32);
});

test('a wood-colored circle is left alone', () => {
  const wood = paintFrame({
    width: 320,
    height: 240,
    background: [236, 232, 224],
    circles: [{ cx: 160, cy: 120, radius: 36, color: [202, 185, 162] }],
  });
  assert.equal(findBall(wood), null);
});

test('the photographed Wilson ball is outlined', () => {
  const jpeg = fs.readFileSync(path.join(fixtureDir(), 'wilson-ball.jpg'));
  const frame = decodeJpegBase64(Buffer.from(jpeg).toString('base64'), 1);
  assert.ok(frame);
  const ball = findBall(frame);
  assert.ok(ball);
  assert.ok(Math.abs(ball.cx - 0.5) < 0.08, `cx ${ball.cx}`);
  assert.ok(Math.abs(ball.cy - 0.5) < 0.08, `cy ${ball.cy}`);
  assert.ok(ball.radiusPx > frame.width * 0.25, `radius ${ball.radiusPx}`);
  assert.ok(ball.confidence > 0.5);
});

test('the reference photo outlines the ball and leaves the room alone', () => {
  const jpeg = fs.readFileSync(path.join(fixtureDir(), 'wilson-scene.jpg'));
  const frame = decodeJpegBase64(Buffer.from(jpeg).toString('base64'), 1);
  assert.ok(frame);
  const ball = findBall(frame);
  assert.ok(ball);
  assert.ok(Math.abs(ball.cx - 0.489) < 0.02, `cx ${ball.cx}`);
  assert.ok(Math.abs(ball.cy - 0.527) < 0.02, `cy ${ball.cy}`);
  assert.ok(Math.abs(ball.radiusPx / frame.width - 0.18) < 0.015, `radius ${ball.radiusPx}`);

  assert.equal(findBall(cropFrame(frame, 0, 0, 0.42, 0.28)), null);
  assert.equal(findBall(cropFrame(frame, 0, 0.67, 1, 0.98)), null);
  assert.equal(findBall(cropFrame(frame, 0, 0.28, 0.3, 0.5)), null);
  assert.equal(findBall(cropFrame(frame, 0.16, 0.84, 0.84, 1)), null);

  const encoded = encodeJpeg({ width: frame.width, height: frame.height, data: frame.rgba }, 15);
  const rough = decodeJpegBase64(Buffer.from(encoded.data).toString('base64'), 2, 2);
  assert.ok(rough);
  const again = findBall(rough);
  assert.ok(again);
  assert.ok(Math.abs(again.cx - ball.cx) < 0.04, `jpeg cx ${again.cx}`);
  assert.ok(Math.abs(again.cy - ball.cy) < 0.04, `jpeg cy ${again.cy}`);
  assert.ok(Math.abs(again.radiusPx - ball.radiusPx) / ball.radiusPx < 0.12, `jpeg radius ${again.radiusPx}`);
});

test('every training photo outlines the ball at full confidence', () => {
  const expected = [
    { file: '1524.jpg', cx: 0.481, cy: 0.519, radius: 86.4 },
    { file: '1525.jpg', cx: 0.355, cy: 0.51, radius: 48 },
    { file: '1526.jpg', cx: 0.639, cy: 0.577, radius: 20.8 },
    { file: '1527.jpg', cx: 0.491, cy: 0.526, radius: 18 },
    { file: '1528.jpg', cx: 0.643, cy: 0.287, radius: 50.4 },
  ];
  for (const photo of expected) {
    const jpeg = fs.readFileSync(path.join(fixtureDir(), 'training-set', photo.file));
    const frame = decodeJpegBase64(Buffer.from(jpeg).toString('base64'), 1);
    assert.ok(frame);
    const ball = findBall(frame);
    assert.ok(ball, photo.file);
    assert.equal(ball.confidence, 1, photo.file);
    assert.ok(Math.abs(ball.cx - photo.cx) < 0.03, `${photo.file} cx ${ball.cx}`);
    assert.ok(Math.abs(ball.cy - photo.cy) < 0.03, `${photo.file} cy ${ball.cy}`);
    assert.ok(Math.abs(ball.radiusPx - photo.radius) / photo.radius < 0.12, `${photo.file} radius ${ball.radiusPx}`);
    const area = (Math.PI * ball.radiusPx * ball.radiusPx) / (frame.width * frame.height);
    assert.ok(area < 0.2, `${photo.file} area ${area}`);
    const again = findBall(frame);
    assert.deepEqual(again, ball, photo.file);
    const held = findBall(frame, { cx: ball.cx, cy: ball.cy, radiusPx: ball.radiusPx });
    assert.ok(held, photo.file);
    assert.equal(held.confidence, 1, photo.file);
    assert.ok(Math.abs(held.cx - ball.cx) < 0.02, `${photo.file} held cx ${held.cx}`);
    assert.ok(Math.abs(held.cy - ball.cy) < 0.02, `${photo.file} held cy ${held.cy}`);
    assert.ok(Math.abs(held.radiusPx - ball.radiusPx) / ball.radiusPx < 0.08, `${photo.file} held radius ${held.radiusPx}`);
  }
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

function fixtureDir(): string {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
}

function cropFrame(
  frame: { width: number; height: number; rgba: Uint8Array; timestampMs: number },
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const left = Math.max(0, Math.floor(frame.width * x0));
  const top = Math.max(0, Math.floor(frame.height * y0));
  const right = Math.min(frame.width, Math.ceil(frame.width * x1));
  const bottom = Math.min(frame.height, Math.ceil(frame.height * y1));
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const src = ((top + y) * frame.width + left) * 4;
    rgba.set(frame.rgba.subarray(src, src + width * 4), y * width * 4);
  }
  return { width, height, rgba, timestampMs: frame.timestampMs };
}

function paintBand(
  frame: { width: number; rgba: Uint8Array },
  cx: number,
  cy: number,
  radius: number,
  y0: number,
  y1: number,
  color: [number, number, number],
) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = 0; x < frame.width; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > radius * radius) continue;
      const index = (y * frame.width + x) * 4;
      frame.rgba[index] = color[0];
      frame.rgba[index + 1] = color[1];
      frame.rgba[index + 2] = color[2];
    }
  }
}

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
