import assert from 'node:assert/strict';
import test from 'node:test';
import { findDarkBall, pickContinuityCamera } from './continuity-camera.mjs';

test('Chrome selects Rohans Iphone 17 from the Mac camera list', () => {
  const iphone = { kind: 'videoinput', deviceId: 'iphone-17', label: "Rohan's iPhone 17 Camera" };
  const mac = { kind: 'videoinput', deviceId: 'facetime', label: 'FaceTime HD Camera' };
  const picked = pickContinuityCamera([mac, iphone, { kind: 'audioinput', deviceId: 'mic', label: 'Microphone' }]);
  assert.equal(picked.deviceId, 'iphone-17');
  assert.equal(
    pickContinuityCamera([{ kind: 'videoinput', deviceId: 'exact', label: 'Rohans Iphone 17' }]).deviceId,
    'exact',
  );
});

test('an unnamed iPhone camera is still preferred over the MacBook camera', () => {
  const picked = pickContinuityCamera([
    { kind: 'videoinput', deviceId: 'mac', label: 'MacBook Pro Camera' },
    { kind: 'videoinput', deviceId: 'phone', label: 'iPhone' },
  ]);
  assert.equal(picked.deviceId, 'phone');
  assert.equal(pickContinuityCamera([{ kind: 'videoinput', deviceId: 'mac', label: 'FaceTime HD Camera' }]), null);
});

test('a dark ball is found in a camera frame', () => {
  const width = 80;
  const height = 60;
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = 190;
    rgba[i * 4 + 1] = 198;
    rgba[i * 4 + 2] = 204;
    rgba[i * 4 + 3] = 255;
  }
  const cx = 24;
  const cy = 30;
  const radius = 10;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= radius * radius) {
        const index = (y * width + x) * 4;
        rgba[index] = 20;
        rgba[index + 1] = 22;
        rgba[index + 2] = 24;
      }
    }
  }
  const ball = findDarkBall(rgba, width, height);
  assert.ok(ball);
  assert.ok(Math.abs(ball.cx * width - cx) < 4);
  assert.ok(Math.abs(ball.cy * height - cy) < 4);
  assert.ok(ball.confidence > 0.5);
});
