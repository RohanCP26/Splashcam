import type { CameraFrame } from '../vision/distance';
import { findBall } from '../vision/ballTracker';
import { decodeJpegBase64 } from '../vision/decodeFrame';

/** Small enough that an iPhone still stays under the viewer socket limit and comes back quickly. */
export const LIVE_JPEG_QUALITY = 0.15;
/** A hung takePictureAsync must not freeze the next still. */
export const CAPTURE_BUDGET_MS = 1200;
/** Keep a short gap when the camera returns faster than the laptop can show. */
export const CAPTURE_GAP_MS = 50;
/** Stay under the viewer limit so one oversized still is skipped instead of stalling the socket. */
export const MAX_FRAME_CHARS = 6_000_000;

export interface LiveBall {
  cx: number;
  cy: number;
  radiusPx: number;
  confidence: number;
}

export function frameFits(image: string | null | undefined, limit = MAX_FRAME_CHARS): image is string {
  return typeof image === 'string' && image.length > 0 && image.length <= limit;
}

export function nextCaptureDelay(elapsedMs: number, gapMs = CAPTURE_GAP_MS): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return gapMs;
  return Math.max(0, gapMs - elapsedMs);
}

export function imageFrameMessage(shot: number, image: string) {
  return { type: 'frame' as const, shot, image, width: 0, height: 0, ball: null };
}

export function detectionFrameMessage(shot: number, width: number, height: number, ball: LiveBall | null) {
  return { type: 'frame' as const, shot, width, height, ball };
}

export function readLiveFrame(image: string, timestampMs: number): {
  decoded: CameraFrame | null;
  width: number;
  height: number;
  ball: LiveBall | null;
  confidence: number | null;
} {
  const decoded = decodeJpegBase64(image, timestampMs);
  if (!decoded) return { decoded: null, width: 0, height: 0, ball: null, confidence: null };
  const sighting = findBall(decoded);
  const ball = sighting
    ? {
        cx: sighting.cx,
        cy: sighting.cy,
        radiusPx: sighting.radiusPx,
        confidence: Math.round(sighting.confidence * 100) / 100,
      }
    : null;
  return {
    decoded,
    width: decoded.width,
    height: decoded.height,
    ball,
    confidence: sighting ? sighting.confidence : null,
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
