import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';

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
    #stage { flex: 1; min-height: 0; width: 100%; display: block; }
  </style>
</head>
<body>
  <header>
    <h1>SPLASHCAM TRAINING</h1>
    <div>
      <div id="percent">—</div>
      <span id="caption">Waiting for the phone</span>
    </div>
  </header>
  <canvas id="stage"></canvas>
  <script>
    const percent = document.getElementById('percent');
    const caption = document.getElementById('caption');
    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    let pending = null;
    let painting = false;
    let lastMessage = null;
    let retries = 0;
    let socket;

    function resize() {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, canvas.clientWidth * ratio);
      canvas.height = Math.max(1, canvas.clientHeight * ratio);
    }
    window.addEventListener('resize', () => {
      if (!lastMessage) return;
      pending = lastMessage;
      void paint();
    });

    function drawFrame(message) {
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => {
          resize();
          if (canvas.clientWidth < 2 || canvas.clientHeight < 2) {
            if (retries < 20) {
              retries += 1;
              setTimeout(() => {
                pending = message;
                void paint();
              }, 50);
            }
            resolve();
            return;
          }
          retries = 0;
          lastMessage = message;
          ctx.fillStyle = '#070605';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
          const width = image.width * scale;
          const height = image.height * scale;
          const left = (canvas.width - width) / 2;
          const top = (canvas.height - height) / 2;
          ctx.drawImage(image, left, top, width, height);
          const ball = message.ball;
          if (ball && message.width > 0) {
            const x = left + ball.cx * width;
            const y = top + ball.cy * height;
            const radius = Math.max(10, ball.radiusPx * (width / message.width));
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.strokeStyle = '#3DDC97';
            ctx.lineWidth = Math.max(3, 4 * (window.devicePixelRatio || 1));
            ctx.stroke();
            const score = Math.round(ball.confidence * 100);
            ctx.font = '700 ' + Math.round(18 * (window.devicePixelRatio || 1)) + 'px sans-serif';
            ctx.fillStyle = '#3DDC97';
            ctx.fillText(score + '%', x + radius + 8, y);
            percent.textContent = score + '%';
            caption.textContent = 'Ball detected';
          } else {
            percent.textContent = '—';
            caption.textContent = 'No ball in frame';
          }
          resolve();
        };
        image.onerror = () => resolve();
        image.src = 'data:image/jpeg;base64,' + message.image;
      });
    }

    async function paint() {
      if (painting) return;
      painting = true;
      while (pending) {
        const message = pending;
        pending = null;
        await drawFrame(message);
      }
      painting = false;
    }

    function connect() {
      const protocol = location.protocol === 'https:' ? 'wss://' : 'ws://';
      socket = new WebSocket(protocol + location.host + '/live?role=viewer');
      socket.onopen = () => {
        if (percent.textContent === '—') caption.textContent = 'Waiting for a frame';
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message && message.type === 'frame' && typeof message.image === 'string') {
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
  </script>
</body>
</html>`;

export async function startTrainingViewer(options = {}) {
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
      if (text.length > 8_000_000) return;
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (!message || message.type !== 'frame' || typeof message.image !== 'string') return;
      latest = text;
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

function listenPort(server) {
  const address = server.address();
  return typeof address === 'object' && address ? address.port : 8791;
}

function openOnLaptop(url) {
  if (process.env.CI === '1' || process.env.TRAINING_VIEWER_NO_OPEN === '1') return;
  const platform = process.platform;
  if (platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
}

const launchedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (launchedDirectly) {
  const port = Number(process.env.TRAINING_VIEWER_PORT ?? 8791);
  startTrainingViewer({ port, launchBrowser: true })
    .then((viewer) => {
      console.log(`Training viewer ready at ${viewer.url}`);
      console.log('It opens in the laptop browser when the phone turns on training mode.');
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
