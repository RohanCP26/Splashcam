import { useEffect, useState, type RefObject } from 'react';
import type { CameraHandle } from '../components/CameraStage';
import {
  CAPTURE_BUDGET_MS,
  LIVE_JPEG_QUALITY,
  captureWithin,
  detectionFrameMessage,
  frameFits,
  imageFrameMessage,
  nextCaptureDelay,
  readLiveFrame,
} from './liveFrame';
import { useViewerSocket } from './useViewerSocket';

export function useTrainingLink(cameraRef: RefObject<CameraHandle | null>, active: boolean, capture = true) {
  const viewer = useViewerSocket(active);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [cameraMissing, setCameraMissing] = useState(false);

  useEffect(() => {
    if (!active || !capture) return;
    let cancelled = false;
    let loopTimer: ReturnType<typeof setTimeout> | null = null;
    let busy = false;
    let missedFrames = 0;
    let shot = 0;

    const arm = (delay: number) => {
      if (loopTimer) clearTimeout(loopTimer);
      loopTimer = setTimeout(() => void tick(), delay);
    };

    const tick = async () => {
      if (cancelled) return;
      const socket = viewer.socketRef.current;
      if (busy || socket?.readyState !== WebSocket.OPEN) {
        arm(busy ? 60 : 200);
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
        if (!status.timedOut) {
          missedFrames += 1;
          if (missedFrames >= 3) setCameraMissing(true);
        }
        return;
      }
      missedFrames = 0;
      setCameraMissing(false);
      shot += 1;
      const frameShot = shot;
      const jpeg = image;
      const current = socket;
      // Queue the next still before detection. The camera wait then overlaps the decode.
      arm(frameFits(jpeg) ? nextCaptureDelay(elapsed) : 80);
      if (current.readyState === WebSocket.OPEN && frameFits(jpeg)) {
        try {
          current.send(JSON.stringify(imageFrameMessage(frameShot, jpeg)));
        } catch {
          // The next still is the next picture on the laptop.
        }
      }
      setTimeout(() => {
        if (cancelled || current.readyState !== WebSocket.OPEN) return;
        const reading = readLiveFrame(jpeg, 0);
        if (!cancelled) setConfidence(reading.confidence);
        try {
          current.send(JSON.stringify(detectionFrameMessage(frameShot, reading.width, reading.height, reading.ball)));
        } catch {
          // The picture is already on the laptop. The outline catches up on the next frame.
        }
      }, 0);
    };

    arm(300);
    return () => {
      cancelled = true;
      if (loopTimer) clearTimeout(loopTimer);
    };
  }, [active, cameraRef, capture, viewer.socketRef]);

  return {
    link: viewer.link,
    confidence,
    cameraMissing,
    viewerUrl: viewer.viewerUrl,
    localOnly: viewer.localOnly,
  };
}
