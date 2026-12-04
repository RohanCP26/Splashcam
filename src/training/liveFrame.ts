import type { BallHint } from '../vision/ballTracker';
import type { CameraFrame } from '../vision/distance';
import { findBall } from '../vision/ballTracker';
import { decodeJpegBase64 } from '../vision/decodeFrame';

/** Small stills come back quickly from takePictureAsync. */
export const LIVE_JPEG_QUALITY = 0.15;
/** A hung takePictureAsync must not freeze the next still. */
export const CAPTURE_BUDGET_MS = 1200;
/** Keep a short gap when the camera returns faster than the next still should start. */
export const CAPTURE_GAP_MS = 50;

export interface LiveBall {
  cx: number;
  cy: number;
  radiusPx: number;
  confidence: number;
  distanceFeet: number;
}

export function nextCaptureDelay(elapsedMs: number, gapMs = CAPTURE_GAP_MS): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return gapMs;
  return Math.max(0, gapMs - elapsedMs);
}

export function readLiveFrame(image: string, timestampMs: number, hint: BallHint | null = null): {
  decoded: CameraFrame | null;
  width: number;
  height: number;
  ball: LiveBall | null;
  confidence: number | null;
  distanceFeet: number | null;
} {
  const decoded = decodeJpegBase64(image, timestampMs);
  if (!decoded) return { decoded: null, width: 0, height: 0, ball: null, confidence: null, distanceFeet: null };
  const sighting = findBall(decoded, hint);
  const ball = sighting
    ? {
        cx: sighting.cx,
        cy: sighting.cy,
        radiusPx: sighting.radiusPx,
        confidence: Math.round(sighting.confidence * 100) / 100,
        distanceFeet: sighting.distanceFeet,
      }
    : null;
  return {
    decoded,
    width: decoded.width,
    height: decoded.height,
    ball,
    confidence: sighting ? sighting.confidence : null,
    distanceFeet: sighting ? sighting.distanceFeet : null,
  };
}

/**
 * Resolves with the camera result, or null when the budget passes.
 * `finished` waits for the real camera call so a new still does not overlap a hung one.
 */
export function captureWithin<T>(
  work: Promise<T | null | undefined>,
  budgetMs: number,
  status: { timedOut: boolean } = { timedOut: false },
): { result: Promise<T | null>; finished: Promise<T | null> } {
  const finished = work.then(
    (value) => value ?? null,
    () => null,
  );
  const result = new Promise<T | null>((resolve) => {
    const timer = setTimeout(() => {
      status.timedOut = true;
      resolve(null);
    }, budgetMs);
    finished.then((value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
  return { result, finished };
}
