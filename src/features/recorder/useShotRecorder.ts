import { useEffect, useRef, useState } from 'react';
import { applyModeShot, armChance, currentLook, initialMode, tickMode, type ModeSnapshot } from '../../domain/gameModes';
import { createId } from '../../domain/id';
import { buildShot, recomputeSession } from '../../domain/shots';
import type { GameMode, HeadToHeadSide, Shot } from '../../domain/types';
import { createShotDetector } from '../../detection/createShotDetector';
import type { ShotDetector, ShotLook } from '../../detection/ShotDetector';
import type { CameraHandle } from '../../components/CameraStage';
import { useApp } from '../../state/AppContext';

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

  const modeRef = useRef(options.mode);
  const userRef = useRef(options.userId);
  const h2hRef = useRef(options.headToHead ?? null);
  const stateRef = useRef(snapshot);
  const shotsRef = useRef<Shot[]>([]);
  const detectorRef = useRef<ShotDetector | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const videoRef = useRef<Promise<{ uri: string } | undefined> | null>(null);
  const startedRef = useRef(0);
  const sessionRef = useRef('');
  const stoppingRef = useRef(false);
  const phaseRef = useRef(phase);
  const onSavedRef = useRef(options.onSaved);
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
      detectorRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  function toggleChance() {
    const next = armChance(stateRef.current);
    stateRef.current = next;
    setSnapshot(next);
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
    const initial = initialMode(mode, startedAt);
    stateRef.current = initial;
    setSnapshot(initial);
    setElapsedMs(0);
    setNotice(null);
    setPhase('recording');

    const detector = createShotDetector();
    detectorRef.current = detector;
    detector.setLook(toLook(currentLook(initial)));
    detector.onShot((event) => {
      if (stoppingRef.current || stateRef.current.status === 'complete') return;
      const now = Date.now();
      const applied = applyModeShot(stateRef.current, event, now);
      const shot = buildShot({
        sessionId,
        index: shotsRef.current.length,
        recordedAt: new Date(now).toISOString(),
        event,
        zone: applied.zone,
        distanceFeet: applied.distanceFeet,
        courtX: applied.courtX,
        courtY: applied.courtY,
        buzzerEligible: applied.buzzerEligible,
        pointsAwarded: applied.pointsAwarded,
        videoUri: null,
      });
      shotsRef.current = [...shotsRef.current, shot];
      stateRef.current = applied.state;
      detector.setLook(toLook(currentLook(applied.state)));
      setSnapshot(applied.state);
      setElapsedMs(now - startedAt);
      if (applied.state.status === 'complete') void finish();
    });
    detector.start({ mode, startedAtMs: startedAt });
    videoRef.current = cameraRef.current?.startRecording() ?? null;
    timerRef.current = setInterval(() => {
      const now = Date.now();
      setElapsedMs(now - startedRef.current);
      const ticked = tickMode(stateRef.current, now);
      stateRef.current = ticked;
      setSnapshot(ticked);
      if (ticked.status === 'complete') void finish();
    }, 250);
  }

  async function finish() {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setPhase('saving');
    detectorRef.current?.stop();
    detectorRef.current = null;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    cameraRef.current?.stopRecording();
    let videoUri: string | null = null;
    try {
      videoUri = (await videoRef.current)?.uri ?? null;
    } catch {
      videoUri = null;
    }
    const userId = userRef.current;
    if (!userId) {
      setPhase('idle');
      return;
    }
    const shots = shotsRef.current.map((shot) => ({
      ...shot,
      videoSegment: { ...shot.videoSegment, uri: videoUri },
    }));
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
      videoUri,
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
