import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { findDarkBall, IPHONE_CAMERA_NAME, pickContinuityCamera } from './continuity-camera.mjs';

export const MAX_VIEWER_MESSAGE_CHARS = 16_000_000;

export function mergeViewerFrame(previous, message) {
  if (!previous) return message;
  const image = typeof message?.image === 'string' && message.image.length > 0 ? message.image : previous.image;
  return { ...previous, ...message, image };
}

export function viewerFramePlan(previous, message) {
  const image = typeof message?.image === 'string' && message.image.length > 0 ? message.image : '';
  const shot = message && message.shot != null ? message.shot : (previous?.shot ?? null);
  if (!image) {
    return {
      action: 'overlay',
      message: mergeViewerFrame(previous?.message ?? null, message),
      image: previous?.image ?? '',
      shot: previous?.shot ?? shot,
    };
  }
  if (previous && previous.image === image && shot != null && previous.shot === shot) {
    return {
      action: 'overlay',
      message: mergeViewerFrame(previous.message, message),
      image,
      shot,
    };
  }
  return { action: 'replace', message, image, shot };
}

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Splashcam training</title>
  <style>
    html, body { margin: 0; height: 100%; background: #070605; color: #f6f3ec; font-family: ui-sans-serif, system-ui, sans-serif; }
    body { display: flex; flex-direction: column; }
    header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; padding: 16px 20px 8px; }
    h1 { margin: 0; font-size: 13px; letter-spacing: 0.18em; color: #c6a15a; font-weight: 800; }
    #percent { font-size: 56px; line-height: 0.9; font-weight: 800; color: #3ddc97; }
    #caption { display: block; margin-top: 4px; color: #a88858; font-size: 13px; font-weight: 700; letter-spacing: 0.04em; }
    #frame { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; background: #111; }
    #cameras { display: none; margin-top: 8px; max-width: 320px; background: #1b1814; color: #f6f3ec; border: 1px solid #3a3328; border-radius: 8px; padding: 6px 8px; }
    #video, #mac-camera { width: 100%; height: 100%; object-fit: contain; background: #111; }
    #video:not([src]) { display: none; }
    #mac-camera { display: none; }
    #mac-camera.on { display: block; }
    #video.held { display: none; }
    #overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    #live { display: none; align-items: center; gap: 8px; margin-top: 8px; color: #3ddc97; font-size: 12px; font-weight: 800; letter-spacing: 0.14em; }
    #live.on { display: flex; }
    #dot { width: 8px; height: 8px; border-radius: 4px; background: #3ddc97; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>SPLASHCAM TRAINING</h1>
      <div id="live"><span id="dot"></span>LIVE IPHONE</div>
      <select id="cameras" aria-label="Mac cameras"></select>
    </div>
    <div>
      <div id="percent">—</div>
      <span id="caption">Waiting for the iPhone camera</span>
    </div>
  </header>
  <div id="frame">
    <video id="mac-camera" autoplay playsinline muted></video>
    <img id="video" alt="Live iPhone camera" />
    <canvas id="overlay"></canvas>
  </div>
  <script>
    const percent = document.getElementById('percent');
    const caption = document.getElementById('caption');
    const frame = document.getElementById('frame');
    const video = document.getElementById('video');
    const mac = document.getElementById('mac-camera');
    const cameras = document.getElementById('cameras');
    const canvas = document.getElementById('overlay');
    const pickContinuityCamera = ${pickContinuityCamera.toString()};
    const findDarkBall = ${findDarkBall.toString()};
    const mergeViewerFrame = ${mergeViewerFrame.toString()};
    const viewerFramePlan = ${viewerFramePlan.toString()};
    const IPHONE_CAMERA_NAME = ${JSON.stringify(IPHONE_CAMERA_NAME)};
    let viewState = null;
    let loadToken = 0;
    let usingMacCamera = false;
    let macStream = null;
    let sampleTimer = null;
    const live = document.getElementById('live');
    const ctx = canvas.getContext('2d');
    let pending = null;
    let lastMessage = null;
    let socket;
    let liveTimer = null;

    function markLive() {
      live.classList.add('on');
      if (liveTimer) clearTimeout(liveTimer);
      liveTimer = setTimeout(() => live.classList.remove('on'), 1500);
    }

    function imageBox() {
      const picture = usingMacCamera ? mac : video;
      const bounds = frame.getBoundingClientRect();
      const naturalW = picture.videoWidth || picture.naturalWidth || (lastMessage && lastMessage.width) || 1;
      const naturalH = picture.videoHeight || picture.naturalHeight || (lastMessage && lastMessage.height) || 1;
      const scale = Math.min(bounds.width / naturalW, bounds.height / naturalH);
      const width = naturalW * scale;
      const height = naturalH * scale;
      return { bounds, left: (bounds.width - width) / 2, top: (bounds.height - height) / 2, width, height };
    }

    function drawCircle(message) {
      const box = imageBox();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, box.bounds.width * ratio);
      canvas.height = Math.max(1, box.bounds.height * ratio);
      canvas.style.width = box.bounds.width + 'px';
      canvas.style.height = box.bounds.height + 'px';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const ball = message.ball;
      const sourceWidth = message.width || (usingMacCamera ? mac.videoWidth : video.naturalWidth);
      if (!ball || !(sourceWidth > 0)) {
        if (video.getAttribute('src')) {
          percent.textContent = '—';
          caption.textContent = 'No ball in frame';
        }
        return;
      }
      const x = (box.left + ball.cx * box.width) * ratio;
      const y = (box.top + ball.cy * box.height) * ratio;
      const radius = Math.max(8 * ratio, ball.radiusPx * (box.width / sourceWidth) * ratio);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#3DDC97';
      ctx.lineWidth = Math.max(3, 4 * ratio);
      ctx.stroke();
      const score = Math.round(ball.confidence * 100);
      ctx.font = '700 ' + Math.round(18 * ratio) + 'px sans-serif';
      ctx.fillStyle = '#3DDC97';
      ctx.fillText(score + '%', x + radius + 8, y);
      percent.textContent = score + '%';
      caption.textContent = 'Ball detected';
    }

    function releaseMacCamera() {
      usingMacCamera = false;
      mac.classList.remove('on');
      video.classList.remove('held');
      if (sampleTimer) {
        clearInterval(sampleTimer);
        sampleTimer = null;
      }
      if (macStream) {
        macStream.getTracks().forEach((track) => track.stop());
        macStream = null;
      }
    }

    function showFrame(message) {
      markLive();
      const plan = viewerFramePlan(viewState, message);
      viewState = plan;
      lastMessage = plan.message;
      if (plan.action !== 'replace') {
        const picture = usingMacCamera ? mac : video;
        if (picture.videoWidth || picture.naturalWidth || video.getAttribute('src')) drawCircle(lastMessage);
        return;
      }
      // A newer jpeg replaces the picture even when an older load is still in flight.
      releaseMacCamera();
      const token = ++loadToken;
      const loader = new Image();
      loader.onload = () => {
        if (token !== loadToken) return;
        video.src = loader.src;
        drawCircle(lastMessage);
      };
      loader.onerror = () => {};
      loader.src = 'data:image/jpeg;base64,' + plan.image;
    }

    window.addEventListener('resize', () => {
      if (lastMessage) drawCircle(lastMessage);
    });

    function paint() {
      const message = pending;
      if (!message) return;
      pending = null;
      showFrame(message);
      if (pending) paint();
    }

    function connect() {
      const protocol = location.protocol === 'https:' ? 'wss://' : 'ws://';
      socket = new WebSocket(protocol + location.host + '/live?role=viewer');
      socket.onopen = () => {
        if (!usingMacCamera && percent.textContent === '—' && caption.textContent === 'Waiting for the iPhone camera') {
          caption.textContent = 'Waiting for a frame';
        }
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message && message.type === 'frame' && (typeof message.image === 'string' || message.shot != null)) {
            pending = message;
            void paint();
          }
        } catch (error) {
          caption.textContent = 'Bad frame';
        }
      };
      socket.onclose = () => {
        caption.textContent = 'Reconnecting to the viewer';
        setTimeout(connect, 1000);
      };
    }
    connect();

    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

    function fillCameras(devices) {
      const videos = devices.filter((device) => device.kind === 'videoinput' && device.deviceId);
      cameras.replaceChildren();
      for (const device of videos) {
        const option = document.createElement('option');
        option.value = device.deviceId;
        option.textContent = device.label || 'Camera';
        cameras.appendChild(option);
      }
      cameras.style.display = videos.length ? 'block' : 'none';
    }

    async function openMacCamera(deviceId) {
      if (macStream) macStream.getTracks().forEach((track) => track.stop());
      macStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      mac.srcObject = macStream;
      await mac.play();
      usingMacCamera = true;
      mac.classList.add('on');
      video.classList.add('held');
      live.classList.add('on');
      cameras.value = deviceId;
      const track = macStream.getVideoTracks()[0];
      caption.textContent = (track && track.label) || IPHONE_CAMERA_NAME;
    }

    function sampleMacFrame() {
      if (!usingMacCamera || !mac.videoWidth) return;
      const width = 360;
      const height = Math.max(1, Math.round(mac.videoHeight * (width / mac.videoWidth)));
      sampleCanvas.width = width;
      sampleCanvas.height = height;
      sampleCtx.drawImage(mac, 0, 0, width, height);
      const pixels = sampleCtx.getImageData(0, 0, width, height);
      const ball = findDarkBall(pixels.data, width, height);
      lastMessage = { ball, width, height };
      const track = macStream && macStream.getVideoTracks()[0];
      const label = (track && track.label) || IPHONE_CAMERA_NAME;
      if (ball) {
        percent.textContent = Math.round(ball.confidence * 100) + '%';
        caption.textContent = label;
      } else {
        percent.textContent = '—';
        caption.textContent = label + ' · No ball in frame';
      }
      drawCircle(lastMessage);
    }

    async function useIphoneCamera(deviceId) {
      caption.textContent = 'Looking for ' + IPHONE_CAMERA_NAME;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        caption.textContent = 'Chrome on this Mac cannot open a camera';
        return;
      }
      try {
        if (!deviceId) {
          const warmup = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          warmup.getTracks().forEach((track) => track.stop());
        }
        const devices = await navigator.mediaDevices.enumerateDevices();
        fillCameras(devices);
        const match = deviceId
          ? devices.find((device) => device.deviceId === deviceId)
          : pickContinuityCamera(devices, IPHONE_CAMERA_NAME);
        if (!match) {
          const names = devices.filter((device) => device.kind === 'videoinput').map((device) => device.label).filter(Boolean);
          caption.textContent = names.length
            ? IPHONE_CAMERA_NAME + ' is not in Chrome yet. Available: ' + names.join(', ')
            : 'Keep ' + IPHONE_CAMERA_NAME + ' near this Mac and on the same Apple ID. Leave the Splashcam camera closed so the Mac can use it.';
          return;
        }
        await openMacCamera(match.deviceId);
        if (!sampleTimer) sampleTimer = setInterval(sampleMacFrame, 200);
      } catch (error) {
        const denied = error && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
        caption.textContent = denied
          ? 'Allow the camera in Chrome, then choose ' + IPHONE_CAMERA_NAME
          : 'Keep ' + IPHONE_CAMERA_NAME + ' near this Mac and on the same Apple ID. Leave the Splashcam camera closed so the Mac can use it.';
      }
    }

    cameras.addEventListener('change', () => void useIphoneCamera(cameras.value));
  </script>
</body>
</html>`;

export async function startTrainingViewer(options = {}) {
  const maxMessageChars = options.maxMessageChars ?? MAX_VIEWER_MESSAGE_CHARS;
  const openBrowser = options.openBrowser ?? (options.launchBrowser ? openOnLaptop : () => {});
  let opened = false;
  let latest = null;
  const viewers = new Set();
  const server = createServer((request, response) => {
    const path = (request.url ?? '/').split('?')[0];
    if (request.method === 'GET' && path === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(PAGE);
      return;
    }
    if (path === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  });
  const sockets = new WebSocketServer({ server, path: '/live' });

  sockets.on('connection', (socket, request) => {
    const role = new URL(request.url ?? '/', 'http://localhost').searchParams.get('role');
    if (role === 'viewer') {
      viewers.add(socket);
      if (latest) socket.send(latest);
      socket.on('close', () => viewers.delete(socket));
      return;
    }
    if (!opened) {
      opened = true;
      openBrowser(`http://localhost:${listenPort(server)}`);
    }
    socket.on('message', (data) => {
      const text = typeof data === 'string' ? data : data.toString('utf8');
      if (text.length > maxMessageChars) return;
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (!message || message.type !== 'frame' || (typeof message.image !== 'string' && message.shot == null)) return;
      latest = rememberFrame(latest, message, text);
      for (const viewer of viewers) {
        if (viewer.readyState === 1) viewer.send(text);
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 8791, '0.0.0.0', resolve);
  });

  const port = listenPort(server);
  const url = `http://localhost:${port}`;
  if (options.openOnListen) {
    opened = true;
    openBrowser(url);
  }
  return {
    port,
    url,
    socketUrl: `ws://127.0.0.1:${port}/live`,
    close: () =>
      new Promise((resolve, reject) => {
        for (const client of sockets.clients) client.terminate();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function rememberFrame(latest, message, text) {
  if (typeof message.image === 'string' || !latest) return text;
  try {
    const previous = JSON.parse(latest);
    if (typeof previous.image !== 'string') return text;
    return JSON.stringify({ ...previous, ...message, image: previous.image });
  } catch {
    return text;
  }
}

function listenPort(server) {
  const address = server.address();
  return typeof address === 'object' && address ? address.port : 8791;
}

export function browserCommand(url, platform = process.platform) {
  if (platform === 'darwin') return { command: 'open', args: ['-a', 'Google Chrome', url] };
  if (platform === 'win32') return { command: 'cmd', args: ['/c', 'start', 'chrome', url] };
  return { command: 'google-chrome', args: ['--new-window', url] };
}

export function fallbackBrowserCommand(url, platform = process.platform) {
  if (platform === 'darwin') return { command: 'open', args: [url] };
  if (platform === 'win32') return { command: 'cmd', args: ['/c', 'start', '', url] };
  return { command: 'xdg-open', args: [url] };
}

function openOnLaptop(url) {
  if (process.env.CI === '1' || process.env.TRAINING_VIEWER_NO_OPEN === '1') return;
  const primary = browserCommand(url);
  const child = spawn(primary.command, primary.args, { stdio: 'ignore' });
  child.on('error', () => openFallback(url));
  child.on('exit', (code) => {
    if (code !== 0) openFallback(url);
  });
}

function openFallback(url) {
  const fallback = fallbackBrowserCommand(url);
  spawn(fallback.command, fallback.args, { detached: true, stdio: 'ignore' }).unref();
}

const launchedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (launchedDirectly) {
  const port = Number(process.env.TRAINING_VIEWER_PORT ?? 8791);
  startTrainingViewer({ port, launchBrowser: true, openOnListen: true })
    .then((viewer) => {
      console.log(`Training viewer ready at ${viewer.url}`);
      console.log('Google Chrome opens that page. The iPhone camera shows up there while training mode or a recording is on.');
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
