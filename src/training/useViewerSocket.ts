import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { trainingViewerHost, trainingViewerHttpUrl, trainingViewerSocketUrl } from './viewerHost';

export function useViewerSocket(active: boolean) {
  const host = trainingViewerHost([expoDebuggerHost(), Constants.expoConfig?.hostUri, Constants.linkingUri]);
  const socketRef = useRef<WebSocket | null>(null);
  const [link, setLink] = useState<'connecting' | 'live' | 'offline'>(active ? 'connecting' : 'offline');

  useEffect(() => {
    if (!active) {
      socketRef.current?.close();
      socketRef.current = null;
      return;
    }
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let socket: WebSocket | null = null;

    const connect = () => {
      if (cancelled) return;
      setLink('connecting');
      const next = new WebSocket(trainingViewerSocketUrl(host));
      let settled = false;
      socket = next;
      socketRef.current = next;
      next.onopen = () => {
        if (!cancelled) setLink('live');
      };
      next.onerror = () => next.close();
      next.onclose = () => {
        if (socketRef.current === next) socketRef.current = null;
        if (cancelled || settled) return;
        settled = true;
        setLink('offline');
        reconnectTimer = setTimeout(connect, 1200);
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [active, host]);

  return {
    socketRef,
    link: active ? link : 'offline',
    viewerUrl: trainingViewerHttpUrl(host),
    localOnly: host === '127.0.0.1',
  };
}

function expoDebuggerHost(): string | null {
  const go = Constants.expoGoConfig as { debuggerHost?: string } | null;
  return go?.debuggerHost ?? null;
}
