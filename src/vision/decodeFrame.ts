import { decode as decodeJpeg } from '../vendor/jpeg-js';
import type { CameraFrame } from './distance';
import { decodeJpegEighth, jpegDimensions } from './jpegScale';

/** Full-resolution decode stays under this size. Larger stills are sampled at 1/8. */
export const DECODE_MAX_MEGAPIXELS = 0.5;

export function decodeJpegBase64(base64: string, timestampMs: number, maxResolutionInMP = DECODE_MAX_MEGAPIXELS): CameraFrame | null {
  try {
    const bytes = base64ToBytes(base64);
    const dims = jpegDimensions(bytes);
    const limit = maxResolutionInMP * 1_000_000;
    if (dims && dims.width * dims.height > limit) {
      if (dims.progressive) return null;
      return decodeJpegEighth(bytes, timestampMs);
    }
    const decoded = decodeJpeg(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      tolerantDecoding: true,
      maxResolutionInMP: Math.max(maxResolutionInMP, 0.05),
    });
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
