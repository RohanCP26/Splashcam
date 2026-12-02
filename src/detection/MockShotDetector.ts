import { pickZone, randomCourtPoint } from '../domain/zones';
import type { DetectorSession, ShotDetector, ShotEvent, ShotLook } from './ShotDetector';

export interface MockClock {
  now(): number;
  schedule(fn: () => void, ms: number): () => void;
}

const defaultClock: MockClock = {
  now: () => Date.now(),
  schedule(fn, ms) {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
};

/**
 * Stand-in detector. It emits synthetic shots on an interval while a
 * session is recording. Swap `createShotDetector` when a model exists.
 */
export class MockShotDetector implements ShotDetector {
  private listeners = new Set<(event: ShotEvent) => void>();
  private look: ShotLook | null = null;
  private startedAtMs = 0;
  private running = false;
  private cancel: (() => void) | null = null;
  private readonly rng: () => number;
  private readonly intervalMs: number;
  private readonly clock: MockClock;

  constructor(options?: { rng?: () => number; intervalMs?: number; clock?: MockClock }) {
    this.rng = options?.rng ?? Math.random;
    this.intervalMs = options?.intervalMs ?? 2800;
    this.clock = options?.clock ?? defaultClock;
  }

  start(session: DetectorSession): void {
    this.stop();
    this.startedAtMs = session.startedAtMs;
    this.running = true;
    this.cancel = this.clock.schedule(() => this.emit(), this.intervalMs);
  }

  stop(): void {
    this.running = false;
    this.cancel?.();
    this.cancel = null;
  }

  setLook(look: ShotLook | null): void {
    this.look = look;
  }

  onShot(listener: (event: ShotEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    if (!this.running) return;
    const event = this.makeEvent(this.clock.now() - this.startedAtMs);
    for (const listener of this.listeners) listener(event);
  }

  private makeEvent(elapsedMs: number): ShotEvent {
    const rng = this.rng;
    const result = rng() < 0.48 ? 'make' : 'miss';
    const zone = this.look?.zone ?? pickZone(rng);
    const point = this.look
      ? { courtX: this.look.courtX, courtY: this.look.courtY, distanceFeet: this.look.distanceFeet }
      : randomCourtPoint(zone, rng);
    const arc = 36 + rng() * 22;
    const consistency = 40 + rng() * 55;
    const make = result === 'make';
    const timestampMs = Math.max(0, Math.round(elapsedMs));
    return {
      timestampMs,
      result,
      distanceZone: zone,
      distanceFeet: point.distanceFeet,
      arcDegrees: Math.round(arc * 10) / 10,
      releaseConsistency: Math.round(consistency),
      swish: make && rng() < 0.25,
      bank: make && rng() < 0.12,
      trick: make && rng() < 0.08,
      courtX: point.courtX,
      courtY: point.courtY,
      releaseTimestampMs: timestampMs,
      netTimestampMs: timestampMs + 700,
    };
  }
}
