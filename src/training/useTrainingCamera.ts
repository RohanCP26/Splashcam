import { useEffect, useState, type RefObject } from 'react';
import type { CameraHandle } from '../components/CameraStage';
import { CAPTURE_BUDGET_MS, LIVE_JPEG_QUALITY, captureWithin, nextCaptureDelay, readLiveFrame } from './liveFrame';
import type { BallMark, FrameSize } from './ballOutline';

export interface TrainingSighting {
  confidence: number | null;
  distanceFeet: number | null;
  cameraMissing: boolean;
  frame: FrameSize | null;
  ball: BallMark | null;
}

const CLEAR: TrainingSighting = {
  confidence: null,
  distanceFeet: null,
  cameraMissing: false,
  frame: null,
  ball: null,
};

const MISSING: TrainingSighting = {
  confidence: null,
  distanceFeet: null,
  cameraMissing: true,
  frame: null,
  ball: null,
};

/** Samples the front camera and finds the ball. A missing camera leaves the ball empty. */
export function useTrainingCamera(cameraRef: RefObject<CameraHandle | null>, active: boolean): TrainingSighting {
  const [sighting, setSighting] = useState<TrainingSighting>(CLEAR);

  useEffect(() => {
    if (!active) {
      setSighting(CLEAR);
      return;
    }
    let cancelled = false;
    let loopTimer: ReturnType<typeof setTimeout> | null = null;
    let decodeTimer: ReturnType<typeof setTimeout> | null = null;
    let busy = false;
    let captureMisses = 0;
    let decodeMisses = 0;
    let lastHint: { cx: number; cy: number; radiusPx: number } | null = null;
    let hintMisses = 0;

    const arm = (delay: number) => {
      if (loopTimer) clearTimeout(loopTimer);
      loopTimer = setTimeout(() => void tick(), delay);
    };

    const tick = async () => {
      if (cancelled) return;
      if (busy) {
        arm(60);
        return;
      }
      busy = true;
      const status = { timedOut: false };
      const started = Date.now();
      const pending = captureWithin(
        Promise.resolve(cameraRef.current?.captureFrame({ quality: LIVE_JPEG_QUALITY }) ?? null),
        CAPTURE_BUDGET_MS,
        status,
      );
      let image: string | null = null;
      try {
        image = await pending.result;
      } catch {
        image = null;
      }
      pending.finished.finally(() => {
        busy = false;
      });
      if (cancelled) return;
      const elapsed = Date.now() - started;
      if (!image) {
        arm(status.timedOut ? 80 : 120);
        const availability = cameraRef.current?.availability() ?? 'probe';
        if (availability === 'sim') {
          captureMisses = 0;
          setSighting(MISSING);
          return;
        }
        if (!status.timedOut && availability === 'live') {
          captureMisses += 1;
          if (captureMisses >= 3) setSighting(MISSING);
        }
        return;
      }
      captureMisses = 0;
      arm(nextCaptureDelay(elapsed));
      const jpeg = image;
      if (decodeTimer) clearTimeout(decodeTimer);
      decodeTimer = setTimeout(() => {
        if (cancelled) return;
        const reading = readLiveFrame(jpeg, 0, lastHint);
        if (reading.ball) {
          lastHint = { cx: reading.ball.cx, cy: reading.ball.cy, radiusPx: reading.ball.radiusPx };
          hintMisses = 0;
        } else if (lastHint) {
          hintMisses += 1;
          if (hintMisses >= 3) lastHint = null;
        }
        if (!reading.decoded) {
          decodeMisses += 1;
          if (decodeMisses >= 3) {
            setSighting((prev) => ({ ...prev, confidence: null, distanceFeet: null, ball: null }));
          }
          return;
        }
        decodeMisses = 0;
        setSighting({
          confidence: reading.confidence,
          distanceFeet: reading.ball ? reading.distanceFeet : null,
          cameraMissing: false,
          frame: { width: reading.width, height: reading.height },
          ball: reading.ball
            ? { cx: reading.ball.cx, cy: reading.ball.cy, radiusPx: reading.ball.radiusPx }
            : null,
        });
      }, 0);
    };

    arm(300);
    return () => {
      cancelled = true;
      if (loopTimer) clearTimeout(loopTimer);
      if (decodeTimer) clearTimeout(decodeTimer);
      setSighting(CLEAR);
    };
  }, [active, cameraRef]);

  return sighting;
}
