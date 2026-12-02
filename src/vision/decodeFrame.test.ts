import assert from 'node:assert/strict';
import test from 'node:test';
import { encode as encodeJpeg } from '../vendor/jpeg-js';
import { findBall } from './ballTracker';
import { decodeJpegBase64 } from './decodeFrame';
import { paintFrame } from './paintFrame';

test('a small jpeg keeps its full size', () => {
  const painted = paintFrame({
    width: 32,
    height: 24,
    background: [220, 218, 210],
    timestampMs: 4,
  });
  const frame = decodeJpegBase64(toBase64(painted), 4);
  assert.ok(frame);
  assert.equal(frame.width, 32);
  assert.equal(frame.height, 24);
  assert.equal(frame.timestampMs, 4);
});

test('a large jpeg decodes at one eighth so the tracker can still see the ball', () => {
  const width = 256;
  const height = 192;
  const painted = paintFrame({
    width,
    height,
    background: [226, 224, 218],
    circles: [{ cx: 128, cy: 96, radius: 36, color: [28, 28, 30] }],
  });
  const frame = decodeJpegBase64(toBase64(painted, 90), 8, 0.02);
  assert.ok(frame);
  assert.equal(frame.width, width / 8);
  assert.equal(frame.height, height / 8);
  assert.equal(frame.timestampMs, 8);
  const ball = findBall(frame);
  assert.ok(ball);
  assert.ok(Math.abs(ball.cx - 0.5) < 0.12);
  assert.ok(Math.abs(ball.cy - 0.5) < 0.12);
});

test('a flat jpeg keeps its color when it is sampled down', () => {
  const width = 64;
  const height = 64;
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = 40;
    rgba[i * 4 + 1] = 80;
    rgba[i * 4 + 2] = 120;
    rgba[i * 4 + 3] = 255;
  }
  const frame = decodeJpegBase64(toBase64({ width, height, rgba }, 95), 0, 0.001);
  assert.ok(frame);
  assert.equal(frame.width, 8);
  const offset = (3 * frame.width + 3) * 4;
  assert.ok(Math.abs((frame.rgba[offset] ?? 0) - 40) < 12);
  assert.ok(Math.abs((frame.rgba[offset + 1] ?? 0) - 80) < 12);
  assert.ok(Math.abs((frame.rgba[offset + 2] ?? 0) - 120) < 12);
  assert.equal(decodeJpegBase64('not-a-jpeg', 0), null);
});

function toBase64(frame: { width: number; height: number; rgba: Uint8Array }, quality = 90): string {
  const encoded = encodeJpeg({ width: frame.width, height: frame.height, data: frame.rgba }, quality);
  return Buffer.from(encoded.data).toString('base64');
}
