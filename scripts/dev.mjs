import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viewerScript = path.join(root, 'scripts', 'training-viewer.mjs');

const already = await portOpen(8791);
let viewer = null;
if (!already) {
  viewer = spawn(process.execPath, [viewerScript], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
} else {
  console.log('Training viewer is already on http://localhost:8791');
}

const expo = spawn('npx', ['expo', 'start', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  if (viewer && !viewer.killed) viewer.kill('SIGTERM');
  if (!expo.killed) expo.kill('SIGTERM');
  setTimeout(() => process.exit(code ?? 0), 50);
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
expo.on('exit', (code) => stop(code ?? 0));

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}
