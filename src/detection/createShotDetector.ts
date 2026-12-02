import { MockShotDetector } from './MockShotDetector';
import type { ShotDetector } from './ShotDetector';

/**
 * The trained shot model is not in the app yet.
 * Replace the body of this function with that model. Keep the ShotDetector
 * interface so recording, tags, and highlights stay the same.
 */
export function createShotDetector(): ShotDetector {
  return new MockShotDetector();
}
