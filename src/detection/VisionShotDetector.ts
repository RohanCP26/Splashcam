import { courtPointForFeet, zoneForFeet } from '../domain/zones';
import { findBall } from '../vision/ballTracker';
import { round1, type CameraFrame } from '../vision/distance';
import type { DetectorSession, ShotDetector, ShotEvent, ShotLook, TrackSample } from './ShotDetector';

const COOLDOWN_MS = 900;
const CLOSE_FEET = 1.7;

interface Sample {
  timestampMs: number;
  cx: number;
  cy: number;
  radiusPx: number;
  distanceFeet: number;
}

/**
 * Tracks the black/grey ball from camera frames. A shot is the ball growing
 * toward the phone on the hoop. The points distance is how far it was when
 * that approach started. Centered approaches count as makes.
 */
export class VisionShotDetector implements ShotDetector {
  private running = false;
  private phase: 'watch' | 'approach' | 'cooldown' = 'watch';
  private samples: Sample[] = [];
  private missed = 0;
  private hint: { cx: number; cy: number } | null = null;
  private cooldownUntil = 0;
  private smoothed: number | null = null;
  private shotListeners = new Set<(event: ShotEvent) => void>();
  private trackListeners = new Set<(sample: TrackSample) => void>();

  start(_session: DetectorSession): void {
    this.reset();
    this.running = true;
  }

  stop(): void {
    this.running = false;
    this.reset();
  }

  setLook(_look: ShotLook | null): void {
    // The called spot stays with the mode rules. Distance and make/miss come from the ball.
  }

  onShot(listener: (event: ShotEvent) => void): () => void {
    this.shotListeners.add(listener);
    return () => this.shotListeners.delete(listener);
  }

  onTrack(listener: (sample: TrackSample) => void): () => void {
    this.trackListeners.add(listener);
    return () => this.trackListeners.delete(listener);
  }

  pushFrame(frame: CameraFrame): void {
    if (!this.running) return;
    if (this.phase === 'cooldown' && frame.timestampMs < this.cooldownUntil) {
      const held = findBall(frame, this.hint);
      if (held) this.hint = { cx: held.cx, cy: held.cy };
      this.publishTrack(held?.distanceFeet ?? null, frame.timestampMs);
      return;
    }
    if (this.phase === 'cooldown') {
      this.phase = 'watch';
      this.samples = [];
      this.missed = 0;
    }

    const sighting = findBall(frame, this.hint);
    if (!sighting) {
      this.missed += 1;
      this.publishTrack(null, frame.timestampMs);
      if (this.phase === 'approach' && this.missed >= 2) this.complete(frame.timestampMs);
      return;
    }

    this.missed = 0;
    this.hint = { cx: sighting.cx, cy: sighting.cy };
    this.samples.push({
      timestampMs: frame.timestampMs,
      cx: sighting.cx,
      cy: sighting.cy,
      radiusPx: sighting.radiusPx,
      distanceFeet: sighting.distanceFeet,
    });
    if (this.samples.length > 14) this.samples.shift();
    this.publishTrack(sighting.distanceFeet, frame.timestampMs);

    if (this.phase === 'watch' && this.approaching()) this.phase = 'approach';
    if (this.phase === 'approach' && sighting.distanceFeet <= CLOSE_FEET) this.complete(frame.timestampMs);
  }

  private approaching(): boolean {
    const count = this.samples.length;
    if (count < 3) return false;
    const earlier = this.samples[count - 3];
    const latest = this.samples[count - 1];
    if (!earlier || !latest) return false;
    return (
      latest.radiusPx >= earlier.radiusPx * 1.34 &&
      latest.radiusPx - earlier.radiusPx >= 3.5 &&
      latest.distanceFeet < earlier.distanceFeet - 0.3
    );
  }

  private complete(timestampMs: number): void {
    const event = this.buildEvent(timestampMs);
    this.samples = [];
    this.missed = 0;
    if (!event) {
      this.phase = 'watch';
      this.cooldownUntil = 0;
      return;
    }
    this.phase = 'cooldown';
    this.cooldownUntil = timestampMs + COOLDOWN_MS;
    for (const listener of this.shotListeners) listener(event);
  }

  private buildEvent(timestampMs: number): ShotEvent | null {
    if (this.samples.length < 3) return null;
    const release = this.samples.reduce((far, sample) => (sample.distanceFeet > far.distanceFeet ? sample : far));
    const last = this.samples[this.samples.length - 1];
    if (!last) return null;
    const grew = last.radiusPx >= release.radiusPx * 1.55 || last.distanceFeet <= release.distanceFeet * 0.62;
    if (!grew) return null;

    const centered = last.cx >= 0.36 && last.cx <= 0.64;
    const reachedHoop = last.distanceFeet <= 3.4 || last.radiusPx >= release.radiusPx * 2;
    const result = centered && reachedHoop ? 'make' : 'miss';
    const distanceFeet = round1(release.distanceFeet);
    const court = courtPointForFeet(release.cx, distanceFeet);
    const releaseTimestampMs = Math.max(0, Math.round(release.timestampMs));
    const netTimestampMs = Math.max(releaseTimestampMs, Math.round(last.timestampMs));
    return {
      timestampMs: Math.max(0, Math.round(timestampMs)),
      result,
      distanceZone: zoneForFeet(distanceFeet),
      distanceFeet,
      arcDegrees: arcOf(this.samples),
      releaseConsistency: consistencyOf(this.samples),
      swish: result === 'make' && Math.abs(last.cx - 0.5) <= 0.06 && last.distanceFeet <= 2.6,
      bank: false,
      trick: false,
      courtX: court.courtX,
      courtY: court.courtY,
      releaseTimestampMs,
      netTimestampMs,
    };
  }

  private publishTrack(distanceFeet: number | null, timestampMs: number): void {
    const sample: TrackSample = {
      distanceFeet: this.smooth(distanceFeet),
      timestampMs,
    };
    for (const listener of this.trackListeners) listener(sample);
  }

  private smooth(distanceFeet: number | null): number | null {
    if (distanceFeet == null) {
      this.smoothed = null;
      return null;
    }
    this.smoothed = this.smoothed == null ? distanceFeet : this.smoothed * 0.45 + distanceFeet * 0.55;
    return round1(this.smoothed);
  }

  private reset(): void {
    this.phase = 'watch';
    this.samples = [];
    this.missed = 0;
    this.hint = null;
    this.cooldownUntil = 0;
    this.smoothed = null;
  }
}

function arcOf(samples: Sample[]): number {
  let minY = 1;
  let maxY = 0;
  for (const sample of samples) {
    minY = Math.min(minY, sample.cy);
    maxY = Math.max(maxY, sample.cy);
  }
  const rise = Math.max(0, maxY - minY);
  return round1(Math.min(58, Math.max(32, 34 + rise * 70)));
}

function consistencyOf(samples: Sample[]): number {
  const early = samples.slice(0, Math.max(2, Math.ceil(samples.length / 2)));
  const mean = average(early.map((sample) => sample.radiusPx));
  if (mean <= 0) return 50;
  const variance = average(early.map((sample) => (sample.radiusPx - mean) ** 2));
  const spread = Math.sqrt(variance) / mean;
  return Math.round(Math.min(100, Math.max(0, 100 - spread * 180)));
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
