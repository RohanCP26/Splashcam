import type { DistanceZone, GameMode, ShotResult } from '../domain/types';

/**
 * A look tells the detector where the player is supposed to be shooting.
 * Game modes set this. Free shoot leaves it null and the detector chooses.
 */
export interface ShotLook {
  zone: DistanceZone;
  courtX: number;
  courtY: number;
  distanceFeet: number;
}

export interface DetectorSession {
  mode: GameMode;
  startedAtMs: number;
}

/**
 * One detected shot. The real model should fill the same fields.
 * `releaseTimestampMs` and `netTimestampMs` are session offsets used to
 * slow the release-to-net window in highlight clips.
 */
export interface ShotEvent {
  timestampMs: number;
  result: ShotResult;
  distanceZone: DistanceZone;
  distanceFeet: number;
  arcDegrees: number;
  releaseConsistency: number;
  swish: boolean;
  bank: boolean;
  trick: boolean;
  courtX: number;
  courtY: number;
  releaseTimestampMs: number;
  netTimestampMs: number;
}

/**
 * Replace MockShotDetector with a trained model by implementing this
 * interface. Callers (the recorder) should not need to change.
 */
export interface ShotDetector {
  start(session: DetectorSession): void;
  stop(): void;
  setLook(look: ShotLook | null): void;
  onShot(listener: (event: ShotEvent) => void): () => void;
}
