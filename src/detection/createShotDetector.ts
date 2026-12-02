import type { ShotDetector } from './ShotDetector';
import { VisionShotDetector } from './VisionShotDetector';

/** The live tracker. Swap the class here if a different model replaces it. */
export function createShotDetector(): ShotDetector {
  return new VisionShotDetector();
}
