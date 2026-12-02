/** A mini-hoop ball is about 6.7 inches across. The tracker uses that real size. */
export const BALL_DIAMETER_INCHES = 6.7;

/** Front cameras are assumed to see about 75 degrees across when the device does not say. */
export const ASSUMED_HFOV_DEGREES = 75;

export interface CameraFrame {
  width: number;
  height: number;
  rgba: Uint8Array;
  timestampMs: number;
}

export function focalLengthPx(frameWidth: number, hfovDegrees = ASSUMED_HFOV_DEGREES): number {
  const half = ((hfovDegrees * Math.PI) / 180) / 2;
  return frameWidth / 2 / Math.tan(half);
}

export function distanceFeetFromDiameter(
  diameterPx: number,
  frameWidth: number,
  hfovDegrees = ASSUMED_HFOV_DEGREES,
): number {
  if (!(diameterPx > 1) || !(frameWidth > 0)) return 40;
  const inches = (BALL_DIAMETER_INCHES * focalLengthPx(frameWidth, hfovDegrees)) / diameterPx;
  const feet = inches / 12;
  return round1(clamp(feet, 0.4, 40));
}

export function diameterPxForDistance(
  feet: number,
  frameWidth: number,
  hfovDegrees = ASSUMED_HFOV_DEGREES,
): number {
  const inches = Math.max(0.4, feet) * 12;
  return (BALL_DIAMETER_INCHES * focalLengthPx(frameWidth, hfovDegrees)) / inches;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
