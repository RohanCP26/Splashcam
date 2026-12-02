import { decode as decodeJpeg } from 'jpeg-js';
import type { CameraFrame } from './distance';

export function decodeJpegBase64(base64: string, timestampMs: number): CameraFrame | null {
  try {
    const bytes = base64ToBytes(base64);
    const decoded = decodeJpeg(bytes, { useTArray: true, formatAsRGBA: true, tolerantDecoding: true });
    if (!decoded.width || !decoded.height || decoded.data.length < decoded.width * decoded.height * 4) return null;
    return {
      width: decoded.width,
      height: decoded.height,
      rgba: decoded.data,
      timestampMs,
    };
  } catch {
    return null;
  }
}

function base64ToBytes(input: string): Uint8Array {
  const clean = input.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').replace(/\s/g, '');
  if (typeof globalThis.atob !== 'function') throw new Error('Base64 decoding is unavailable.');
  const binary = globalThis.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
