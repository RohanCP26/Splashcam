import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_VIEWER_MESSAGE_CHARS, browserCommand, startTrainingViewer, viewerFramePlan } from './training-viewer.mjs';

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

test('a newer jpeg replaces the picture and a detection keeps the previous one', () => {
  const first = viewerFramePlan(null, { type: 'frame', shot: 1, image: 'aaa', ball: null });
  assert.equal(first.action, 'replace');
  assert.equal(first.image, 'aaa');
  const detection = viewerFramePlan(first, {
    type: 'frame',
    shot: 1,
    width: 80,
    height: 60,
    ball: { cx: 0.2, cy: 0.3, radiusPx: 6, confidence: 0.64 },
  });
  assert.equal(detection.action, 'overlay');
  assert.equal(detection.image, 'aaa');
  assert.equal(detection.message.ball.confidence, 0.64);
  const next = viewerFramePlan(detection, { type: 'frame', shot: 2, image: 'bbb' });
  assert.equal(next.action, 'replace');
  assert.equal(next.image, 'bbb');
});

test('the page swaps in a jpeg without waiting on the previous load', async () => {
  const viewer = await startTrainingViewer({ port: 0, openBrowser: () => {} });
  try {
    const html = await (await fetch(viewer.url)).text();
    assert.match(html, /loadToken/);
    assert.match(html, /new Image/);
    assert.equal(html.includes('await showFrame'), false);
    assert.ok(MAX_VIEWER_MESSAGE_CHARS >= 16_000_000);
  } finally {
    await viewer.close();
  }
});

test('an oversized frame is dropped and the next frame still arrives', async () => {
  const viewer = await startTrainingViewer({ port: 0, openBrowser: () => {}, maxMessageChars: 80 });
  try {
    const laptop = new WebSocket(`${viewer.socketUrl}?role=viewer`);
    await openedSocket(laptop);
    const phone = new WebSocket(`${viewer.socketUrl}?role=phone`);
    await openedSocket(phone);
    const first = nextMessage(laptop);
    phone.send(JSON.stringify({ type: 'frame', shot: 1, image: 'aaa' }));
    assert.equal(JSON.parse(await first).shot, 1);
    phone.send(JSON.stringify({ type: 'frame', shot: 2, image: 'x'.repeat(200) }));
    const third = nextMessage(laptop);
    phone.send(JSON.stringify({ type: 'frame', shot: 3, image: 'ccc' }));
    assert.equal(JSON.parse(await third).shot, 3);
    laptop.close();
    phone.close();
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
