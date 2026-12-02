import Constants from 'expo-constants';
import { useEffect, useState, type RefObject } from 'react';
import type { CameraHandle } from '../components/CameraStage';
import { findBall } from '../vision/ballTracker';
import { decodeJpegBase64 } from '../vision/decodeFrame';
import { trainingViewerHost, trainingViewerHttpUrl, trainingViewerSocketUrl } from './viewerHost';

export function useTrainingLink(cameraRef: RefObject<CameraHandle | null>, active: boolean) {
  const host = trainingViewerHost([
    expoDebuggerHost(),
    Constants.expoConfig?.hostUri,
    Constants.linkingUri,
  ]);
  const viewerUrl = trainingViewerHttpUrl(host);
  const localOnly = host === '127.0.0.1';
  const [link, setLink] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [cameraMissing, setCameraMissing] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let loopTimer: ReturnType<typeof setTimeout> | null = null;
    let capturing = false;
    let missedFrames = 0;

    const connect = () => {
      if (cancelled) return;
      setLink('connecting');
      const next = new WebSocket(trainingViewerSocketUrl(host));
      let settled = false;
      socket = next;
      next.onopen = () => {
        if (!cancelled) setLink('live');
      };
      next.onerror = () => next.close();
      next.onclose = () => {
        if (cancelled || settled) return;
        settled = true;
        setLink('offline');
        reconnectTimer = setTimeout(connect, 1200);
      };
    };

    const tick = async () => {
      if (cancelled) return;
      if (!capturing && socket?.readyState === WebSocket.OPEN) {
        capturing = true;
        try {
          const image = await cameraRef.current?.captureFrame({ quality: 0.45 });
          if (cancelled) return;
          if (!image) {
            missedFrames += 1;
            if (missedFrames >= 3) setCameraMissing(true);
          } else if (socket.readyState === WebSocket.OPEN) {
            missedFrames = 0;
            setCameraMissing(false);
            const decoded = decodeJpegBase64(image, 0);
            const sighting = decoded ? findBall(decoded) : null;
            setConfidence(sighting ? sighting.confidence : null);
            socket.send(
              JSON.stringify({
                type: 'frame',
                image,
                width: decoded?.width ?? 0,
                height: decoded?.height ?? 0,
                ball: sighting
                  ? {
                      cx: sighting.cx,
                      cy: sighting.cy,
                      radiusPx: sighting.radiusPx,
                      confidence: Math.round(sighting.confidence * 100) / 100,
                    }
                  : null,
              }),
            );
          }
        } catch {
          // The next tick tries the camera again.
        } finally {
          capturing = false;
        }
      }
      if (!cancelled) loopTimer = setTimeout(() => void tick(), 80);
    };

    connect();
    loopTimer = setTimeout(() => void tick(), 400);
    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (loopTimer) clearTimeout(loopTimer);
      socket?.close();
    };
  }, [active, cameraRef, host]);

  return { link, confidence, cameraMissing, viewerUrl, localOnly };
}

function expoDebuggerHost(): string | null {
  const go = Constants.expoGoConfig as { debuggerHost?: string } | null;
  return go?.debuggerHost ?? null;
}
