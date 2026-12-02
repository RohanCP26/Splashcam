import { useEffect, useRef, useState } from 'react';
import type { CameraHandle } from '../../components/CameraStage';
import { applyModeShot, armChance, currentLook, initialMode, tickMode, type ModeSnapshot } from '../../domain/gameModes';
import { createId } from '../../domain/id';
import { pointsAwardedForShot } from '../../domain/scoreboard';
import { buildShot, recomputeSession } from '../../domain/shots';
import type { GameMode, HeadToHeadSide, Shot, ShotResult } from '../../domain/types';
import { createShotDetector } from '../../detection/createShotDetector';
import type { ShotDetector, ShotLook } from '../../detection/ShotDetector';
import {
  CAPTURE_BUDGET_MS,
  LIVE_JPEG_QUALITY,
  captureWithin,
  detectionFrameMessage,
  frameFits,
  imageFrameMessage,
  nextCaptureDelay,
  readLiveFrame,
} from '../../training/liveFrame';
import { useViewerSocket } from '../../training/useViewerSocket';
import { useApp } from '../../state/AppContext';

export interface LiveBoard {
  score: number;
  twos: number;
  threes: number;
  liveFeet: number | null;
  searching: boolean;
  cameraNeeded: boolean;
  last: { result: ShotResult; distanceFeet: number; points: number } | null;
}

const EMPTY_BOARD: LiveBoard = {
  score: 0,
  twos: 0,
  threes: 0,
  liveFeet: null,
  searching: true,
  cameraNeeded: false,
  last: null,
};

export function useShotRecorder(options: {
  mode: GameMode;
  userId: string | null;
  headToHead?: { id: string; side: HeadToHeadSide } | null;
  onSaved: (sessionId: string) => void;
}) {
  const { saveSession, createHeadToHead, ensurePlayerTwo, db } = useApp();
  const cameraRef = useRef<CameraHandle>(null);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'saving'>('idle');
  const [snapshot, setSnapshot] = useState<ModeSnapshot>(() => initialMode(options.mode, Date.now()));
  const [elapsedMs, setElapsedMs] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [board, setBoard] = useState<LiveBoard>(EMPTY_BOARD);

  const modeRef = useRef(options.mode);
  const userRef = useRef(options.userId);
  const h2hRef = useRef(options.headToHead ?? null);
  const stateRef = useRef(snapshot);
  const shotsRef = useRef<Shot[]>([]);
  const detectorRef = useRef<ShotDetector | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const frameTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const capturing = useRef(false);
  const missedCaptures = useRef(0);
  const startedRef = useRef(0);
  const sessionRef = useRef('');
  const stoppingRef = useRef(false);
  const phaseRef = useRef(phase);
  const onSavedRef = useRef(options.onSaved);
  const viewer = useViewerSocket(phase === 'recording');
  const viewerShot = useRef(0);
  phaseRef.current = phase;

  modeRef.current = options.mode;
  userRef.current = options.userId;
  h2hRef.current = options.headToHead ?? null;
  onSavedRef.current = options.onSaved;

  useEffect(() => {
    if (phase === 'idle') {
      const next = initialMode(options.mode, Date.now());
      stateRef.current = next;
      setSnapshot(next);
    }
  }, [options.mode, phase]);

  useEffect(() => {
    return () => {
      stoppingRef.current = true;
      detectorRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
      if (frameTimer.current) clearTimeout(frameTimer.current);
    };
  }, []);

  function toggleChance() {
    const next = armChance(stateRef.current);
    stateRef.current = next;
    setSnapshot(next);
  }

  function scheduleFrame(delay = 80) {
    if (frameTimer.current) clearTimeout(frameTimer.current);
    frameTimer.current = setTimeout(() => void captureOnce(), delay);
  }

  async function captureOnce() {
    if (stoppingRef.current || phaseRef.current !== 'recording') return;
    if (capturing.current) {
      scheduleFrame(80);
      return;
    }
    capturing.current = true;
    const status = { timedOut: false };
    const startedAt = Date.now();
    const pending = captureWithin(
      Promise.resolve(cameraRef.current?.captureFrame({ quality: LIVE_JPEG_QUALITY }) ?? null),
      CAPTURE_BUDGET_MS,
      status,
    );
    let base64: string | null = null;
    try {
      base64 = await pending.result;
    } catch {
      base64 = null;
    }
    pending.finished.finally(() => {
      capturing.current = false;
    });
    if (stoppingRef.current || phaseRef.current !== 'recording') return;
    const elapsed = Date.now() - startedAt;
    // The next still is queued before detection so a slow decode does not hold the camera.
    scheduleFrame(base64 ? nextCaptureDelay(elapsed) : 120);
    if (!base64) {
      if (!status.timedOut) {
        missedCaptures.current += 1;
        if (missedCaptures.current >= 3) {
          setBoard((prev) => ({ ...prev, cameraNeeded: true, searching: false, liveFeet: null }));
        }
      }
      return;
    }
    const jpeg = base64;
    const frameShot = (viewerShot.current += 1);
    const socket = viewer.socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN && frameFits(jpeg)) {
      try {
        socket.send(JSON.stringify(imageFrameMessage(frameShot, jpeg)));
      } catch {
        // The next still is the next picture on the laptop.
      }
    }
    const timestampMs = Date.now() - startedRef.current;
    setTimeout(() => {
      if (stoppingRef.current || phaseRef.current !== 'recording') return;
      const reading = readLiveFrame(jpeg, timestampMs);
      if (!reading.decoded) {
        missedCaptures.current += 1;
        if (missedCaptures.current >= 3) {
          setBoard((prev) => ({ ...prev, cameraNeeded: true, searching: false, liveFeet: null }));
        }
        return;
      }
      missedCaptures.current = 0;
      detectorRef.current?.pushFrame?.(reading.decoded);
      const current = viewer.socketRef.current;
      if (!current || current.readyState !== WebSocket.OPEN) return;
      try {
        current.send(JSON.stringify(detectionFrameMessage(frameShot, reading.width, reading.height, reading.ball)));
      } catch {
        // The picture is already on the laptop.
      }
    }, 0);
  }

  async function start() {
    if (!userRef.current || phaseRef.current !== 'idle') return;
    const mode = modeRef.current;
    let linked = h2hRef.current;
    if (mode === 'head_to_head' && !linked) {
      const opponentId = ensurePlayerTwo();
      const match = createHeadToHead(opponentId);
      if (!match) {
        setNotice('Pick someone else for head-to-head.');
        return;
      }
      linked = { id: match.id, side: 'challenger' };
      h2hRef.current = linked;
    }
    if (linked) {
      const match = db.headToHeads.find((item) => item.id === linked?.id);
      if (match?.status === 'complete') {
        setNotice('That head-to-head is already finished.');
        return;
      }
    }

    const startedAt = Date.now();
    const sessionId = createId('session');
    phaseRef.current = 'recording';
    stoppingRef.current = false;
    shotsRef.current = [];
    startedRef.current = startedAt;
    sessionRef.current = sessionId;
    missedCaptures.current = 0;
    viewerShot.current = 0;
    const initial = initialMode(mode, startedAt);
    stateRef.current = initial;
    setSnapshot(initial);
    setElapsedMs(0);
    setNotice(null);
    setBoard(EMPTY_BOARD);
    setPhase('recording');

    const detector = createShotDetector();
    detectorRef.current = detector;
    detector.setLook(toLook(currentLook(initial)));
    detector.onTrack?.((sample) => {
      if (stoppingRef.current) return;
      setBoard((prev) => ({
        ...prev,
        liveFeet: sample.distanceFeet,
        searching: sample.distanceFeet == null,
        cameraNeeded: false,
      }));
    });
    detector.onShot((event) => {
      if (stoppingRef.current || stateRef.current.status === 'complete') return;
      const now = Date.now();
      const applied = applyModeShot(stateRef.current, event, now);
      const pointsAwarded = pointsAwardedForShot(event.distanceFeet, event.result);
      const shot = buildShot({
        sessionId,
        index: shotsRef.current.length,
        recordedAt: new Date(now).toISOString(),
        event,
        zone: event.distanceZone,
        distanceFeet: event.distanceFeet,
        courtX: event.courtX,
        courtY: event.courtY,
        buzzerEligible: applied.buzzerEligible,
        pointsAwarded,
        videoUri: null,
      });
      shotsRef.current = [...shotsRef.current, shot];
      stateRef.current = applied.state;
      detector.setLook(toLook(currentLook(applied.state)));
      setSnapshot(applied.state);
      setElapsedMs(now - startedAt);
      setBoard((prev) => ({
        ...prev,
        score: prev.score + pointsAwarded,
        twos: prev.twos + (pointsAwarded === 2 ? 1 : 0),
        threes: prev.threes + (pointsAwarded === 3 ? 1 : 0),
        last: { result: event.result, distanceFeet: event.distanceFeet, points: pointsAwarded },
      }));
      if (applied.state.status === 'complete') void finish();
    });
    detector.start({ mode, startedAtMs: startedAt });
    // Stills feed the tracker. A video recording blocks picture capture on iOS, so the session keeps the shots without a video file.
    timerRef.current = setInterval(() => {
      const now = Date.now();
      setElapsedMs(now - startedRef.current);
      const ticked = tickMode(stateRef.current, now);
      stateRef.current = ticked;
      setSnapshot(ticked);
      if (ticked.status === 'complete') void finish();
    }, 250);
    scheduleFrame();
  }

  async function finish() {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setPhase('saving');
    detectorRef.current?.stop();
    detectorRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (frameTimer.current) clearTimeout(frameTimer.current);
    frameTimer.current = null;
    cameraRef.current?.stopRecording();
    const userId = userRef.current;
    if (!userId) {
      setPhase('idle');
      return;
    }
    const shots = shotsRef.current;
    const linked = h2hRef.current;
    const session = recomputeSession({
      id: sessionRef.current,
      userId,
      mode: modeRef.current,
      startedAt: new Date(startedRef.current).toISOString(),
      endedAt: new Date().toISOString(),
      durationMs: Date.now() - startedRef.current,
      shots,
      makes: 0,
      attempts: 0,
      longestStreak: 0,
      points: 0,
      letters: 0,
      completed: stateRef.current.status === 'complete',
      videoUri: null,
      headToHeadId: linked?.id,
      headToHeadSide: linked?.side,
    });
    saveSession(session);
    setPhase('idle');
    onSavedRef.current(session.id);
  }

  return {
    cameraRef,
    phase,
    snapshot,
    elapsedMs,
    notice,
    board,
    start,
    stop: finish,
    toggleChance,
  };
}

function toLook(look: { zone: ShotLook['zone']; courtX: number; courtY: number; distanceFeet: number } | null): ShotLook | null {
  if (!look) return null;
  return {
    zone: look.zone,
    courtX: look.courtX,
    courtY: look.courtY,
    distanceFeet: look.distanceFeet,
  };
}
