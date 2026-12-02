import assert from 'node:assert/strict';
import test from 'node:test';
import { browserCommand, startTrainingViewer } from './training-viewer.mjs';

test('the viewer opens in Google Chrome', () => {
  assert.deepEqual(browserCommand('http://localhost:8791', 'darwin'), {
    command: 'open',
    args: ['-a', 'Google Chrome', 'http://localhost:8791'],
  });
  assert.equal(browserCommand('http://localhost:8791', 'win32').args[2], 'chrome');
  assert.equal(browserCommand('http://localhost:8791', 'linux').command, 'google-chrome');
});

test('a phone frame reaches the laptop page with the ball confidence', async () => {
  const opened = [];
  const viewer = await startTrainingViewer({
    port: 0,
    openBrowser: (url) => opened.push(url),
  });
  try {
    const page = await fetch(viewer.url);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(html, /#3DDC97/);
    assert.match(html, /id="percent"/);
    assert.match(html, /id="video"/);

    const laptop = new WebSocket(`${viewer.socketUrl}?role=viewer`);
    await openedSocket(laptop);
    const phone = new WebSocket(`${viewer.socketUrl}?role=phone`);
    await openedSocket(phone);
    const incoming = nextMessage(laptop);
    phone.send(
      JSON.stringify({
        type: 'frame',
        image: 'abc',
        width: 320,
        height: 240,
        ball: { cx: 0.5, cy: 0.42, radiusPx: 28, confidence: 0.81 },
      }),
    );
    const message = JSON.parse(await incoming);
    assert.equal(message.ball.confidence, 0.81);
    assert.equal(message.ball.cx, 0.5);
    assert.equal(opened.length, 1);
    assert.match(opened[0], new RegExp(`:${viewer.port}$`));

    const late = new WebSocket(`${viewer.socketUrl}?role=viewer`);
    const replay = JSON.parse(await nextMessage(late));
    assert.equal(replay.ball.confidence, 0.81);
    laptop.close();
    phone.close();
    late.close();
  } finally {
    await viewer.close();
  }
});

test('a detection update keeps the camera picture for a new browser tab', async () => {
  const viewer = await startTrainingViewer({ port: 0, openBrowser: () => {} });
  try {
    const laptop = new WebSocket(`${viewer.socketUrl}?role=viewer`);
    await openedSocket(laptop);
    const phone = new WebSocket(`${viewer.socketUrl}?role=phone`);
    await openedSocket(phone);
    const both = collect(laptop, 2);
    phone.send(JSON.stringify({ type: 'frame', shot: 4, image: 'jpeg-bytes', width: 0, height: 0, ball: null }));
    phone.send(
      JSON.stringify({
        type: 'frame',
        shot: 4,
        width: 640,
        height: 480,
        ball: { cx: 0.4, cy: 0.5, radiusPx: 30, confidence: 0.77 },
      }),
    );
    const update = JSON.parse((await both)[1]);
    assert.equal(update.ball.confidence, 0.77);
    assert.equal(update.image, undefined);
    const late = new WebSocket(`${viewer.socketUrl}?role=viewer`);
    const replay = JSON.parse(await nextMessage(late));
    assert.equal(replay.image, 'jpeg-bytes');
    assert.equal(replay.ball.confidence, 0.77);
    assert.equal(replay.width, 640);
    laptop.close();
    phone.close();
    late.close();
  } finally {
    await viewer.close();
  }
});

function openedSocket(socket) {
  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(undefined), { once: true });
    socket.addEventListener('error', () => reject(new Error('socket failed')), { once: true });
  });
}

function collect(socket, count) {
  const messages = [];
  return new Promise((resolve, reject) => {
    const onMessage = (event) => {
      messages.push(String(event.data));
      if (messages.length >= count) {
        socket.removeEventListener('message', onMessage);
        resolve(messages);
      }
    };
    socket.addEventListener('message', onMessage);
    socket.addEventListener('error', () => reject(new Error('socket failed')), { once: true });
  });
}

function nextMessage(socket) {
  return new Promise((resolve, reject) => {
    socket.addEventListener('message', (event) => resolve(String(event.data)), { once: true });
    socket.addEventListener('error', () => reject(new Error('socket failed')), { once: true });
  });
}
