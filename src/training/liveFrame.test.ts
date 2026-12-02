import assert from 'node:assert/strict';
import test from 'node:test';
import { encode as encodeJpeg } from 'jpeg-js';
import { paintFrame } from '../vision/paintFrame';
import {
  MAX_FRAME_CHARS,
  captureWithin,
  frameFits,
  imageFrameMessage,
  nextCaptureDelay,
  readLiveFrame,
} from './liveFrame';

test('live frames stay small enough to send', () => {
  assert.equal(frameFits('abc'), true);
  assert.equal(frameFits(''), false);
  assert.equal(frameFits(null), false);
  assert.equal(frameFits('x'.repeat(MAX_FRAME_CHARS + 1)), false);
  assert.equal(nextCaptureDelay(10), 40);
  assert.equal(nextCaptureDelay(80), 0);
  assert.deepEqual(imageFrameMessage(3, 'jpeg'), {
    type: 'frame',
    shot: 3,
    image: 'jpeg',
    width: 0,
    height: 0,
    ball: null,
  });
});

test('a hung capture lets the loop continue and still settles later', async () => {
  let release: (value: string) => void = () => {};
  const hung = new Promise<string>((resolve) => {
    release = resolve;
  });
  const status = { timedOut: false };
  const pending = captureWithin(hung, 30, status);
  assert.equal(await pending.result, null);
  assert.equal(status.timedOut, true);
  let settled = false;
  pending.finished.then(() => {
    settled = true;
  });
  await delay(15);
  assert.equal(settled, false);
  release('late');
  assert.equal(await pending.finished, 'late');
});

test('reading a live jpeg still finds the ball for the scoreboard', () => {
  const painted = paintFrame({
    width: 160,
    height: 120,
    background: [226, 224, 218],
    circles: [{ cx: 80, cy: 60, radius: 18, color: [24, 24, 26] }],
  });
  const encoded = encodeJpeg({ width: painted.width, height: painted.height, data: painted.rgba }, 90);
  const reading = readLiveFrame(Buffer.from(encoded.data).toString('base64'), 15);
  assert.ok(reading.decoded);
  assert.equal(reading.decoded.timestampMs, 15);
  assert.ok(reading.ball);
  assert.ok(Math.abs(reading.ball.cx - 0.5) < 0.08);
});

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
