import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function lanIpv4() {
  const preferred = [];
  const other = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries ?? []) {
      const isV4 = entry.family === 'IPv4' || entry.family === 4;
      if (!isV4 || entry.internal) continue;
      const address = entry.address;
      if (address.startsWith('169.254.')) continue;
      if (address.startsWith('192.168.') || address.startsWith('10.') || /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)) {
        preferred.push(address);
      } else {
        other.push(address);
      }
    }
  }
  return preferred[0] ?? other[0] ?? null;
}

const env = { ...process.env };
const host = env.REACT_NATIVE_PACKAGER_HOSTNAME || lanIpv4();
if (host) {
  env.REACT_NATIVE_PACKAGER_HOSTNAME = host;
  console.log(`Expo Go on the iPhone should use ${host}. Keep the phone on the same Wi-Fi as this computer.`);
} else {
  console.log('This computer has no Wi-Fi address, so the iPhone cannot reach the dev server. Join Wi-Fi and run npm start again.');
}

const child = spawn(process.execPath, [path.join(root, 'node_modules/expo/bin/cli'), 'start', '--offline', ...process.argv.slice(2)], {
  cwd: root,
  env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
