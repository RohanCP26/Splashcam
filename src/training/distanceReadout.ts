/** Feet label for the training readout. A missing or unusable reading stays hidden. */
export function formatEstimatedDistance(feet: number | null | undefined): string | null {
  if (feet == null || !Number.isFinite(feet) || feet <= 0) return null;
  return `${feet.toFixed(1)} ft`;
}
