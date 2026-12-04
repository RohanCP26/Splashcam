import { distanceFeetFromDiameter, type CameraFrame } from './distance';

export interface BallHint {
  cx: number;
  cy: number;
}

export interface BallSighting {
  cx: number;
  cy: number;
  radiusPx: number;
  distanceFeet: number;
  confidence: number;
}

const MAX_ANALYSIS_WIDTH = 360;

/**
 * Wilson ball colors from the reference photo.
 * Black panels center on RGB 38, 34, 30. The grey band centers on RGB 131, 128, 118.
 * Both stay within chroma 22 and luma 185. The wood floor centers near chroma 40.
 */
const MAX_BALL_CHROMA = 26;
const MAX_BALL_LUMA = 185;

/**
 * Finds the black-and-grey Wilson ball. A pixel matches when it is as neutral as
 * those panels and no brighter than the grey band. Distance comes from how wide it appears.
 */
export function findBall(frame: CameraFrame, hint: BallHint | null = null): BallSighting | null {
  if (frame.width < 8 || frame.height < 8 || frame.rgba.length < frame.width * frame.height * 4) return null;

  const gridW = Math.min(frame.width, MAX_ANALYSIS_WIDTH);
  const scale = frame.width / gridW;
  const gridH = Math.max(1, Math.round(frame.height / scale));
  const count = gridW * gridH;
  const mask = new Uint8Array(count);

  for (let gy = 0; gy < gridH; gy += 1) {
    for (let gx = 0; gx < gridW; gx += 1) {
      const sample = readPixel(frame, (gx + 0.5) * scale - 0.5, (gy + 0.5) * scale - 0.5);
      if (sample.chroma <= MAX_BALL_CHROMA && sample.luma <= MAX_BALL_LUMA) mask[gy * gridW + gx] = 1;
    }
  }

  const seen = new Uint8Array(count);
  let best: { score: number; sighting: BallSighting } | null = null;
  for (let i = 0; i < count; i += 1) {
    if (!mask[i] || seen[i]) continue;
    const blob = flood(i, mask, seen, gridW, gridH);
    const sighting = scoreBlob(blob, gridW, gridH, scale, frame.width, hint);
    if (!sighting) continue;
    if (!best || sighting.score > best.score) best = sighting;
  }

  return best?.sighting ?? null;
}

interface Blob {
  area: number;
  sumX: number;
  sumY: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function flood(start: number, mask: Uint8Array, seen: Uint8Array, gridW: number, gridH: number): Blob {
  const stack = [start];
  seen[start] = 1;
  const blob: Blob = {
    area: 0,
    sumX: 0,
    sumY: 0,
    minX: gridW,
    minY: gridH,
    maxX: 0,
    maxY: 0,
  };
  while (stack.length > 0) {
    const index = stack.pop() as number;
    const x = index % gridW;
    const y = (index - x) / gridW;
    blob.area += 1;
    blob.sumX += x;
    blob.sumY += y;
    if (x < blob.minX) blob.minX = x;
    if (y < blob.minY) blob.minY = y;
    if (x > blob.maxX) blob.maxX = x;
    if (y > blob.maxY) blob.maxY = y;
    if (x > 0 && mask[index - 1] && !seen[index - 1]) {
      seen[index - 1] = 1;
      stack.push(index - 1);
    }
    if (x + 1 < gridW && mask[index + 1] && !seen[index + 1]) {
      seen[index + 1] = 1;
      stack.push(index + 1);
    }
    if (y > 0 && mask[index - gridW] && !seen[index - gridW]) {
      seen[index - gridW] = 1;
      stack.push(index - gridW);
    }
    if (y + 1 < gridH && mask[index + gridW] && !seen[index + gridW]) {
      seen[index + gridW] = 1;
      stack.push(index + gridW);
    }
  }
  return blob;
}

function scoreBlob(
  blob: Blob,
  gridW: number,
  gridH: number,
  scale: number,
  frameWidth: number,
  hint: BallHint | null,
): { score: number; sighting: BallSighting } | null {
  // The Wilson ball in the reference photo fills about 0.73 of its box.
  // Chair legs and floor specks in that photo are larger, ragged, or only a few pixels.
  if (blob.area < 72 || blob.area > gridW * gridH * 0.72) return null;
  const boxW = blob.maxX - blob.minX + 1;
  const boxH = blob.maxY - blob.minY + 1;
  const aspect = boxW / boxH;
  if (aspect < 0.67 || aspect > 1.55) return null;
  const fill = blob.area / (boxW * boxH);
  if (fill < 0.62) return null;

  const roundness = Math.min(boxW, boxH) / Math.max(boxW, boxH);
  const cx = (blob.sumX / blob.area + 0.5) / gridW;
  const cy = (blob.sumY / blob.area + 0.5) / gridH;
  let score = fill * roundness * Math.sqrt(blob.area);
  if (hint) {
    const distance = Math.hypot(cx - hint.cx, cy - hint.cy);
    if (distance < 0.22) score *= 1.35;
  }

  // Box size follows the outer seam. Area shrinks where the logo, a highlight, or a hand covers the ball.
  const radiusPx = ((boxW + boxH) / 4) * scale;
  return {
    score,
    sighting: {
      cx: round3(cx),
      cy: round3(cy),
      radiusPx,
      distanceFeet: distanceFeetFromDiameter(radiusPx * 2, frameWidth),
      confidence: Math.min(1, fill * roundness),
    },
  };
}

function readPixel(frame: CameraFrame, px: number, py: number): { luma: number; chroma: number } {
  const x = Math.min(frame.width - 1, Math.max(0, Math.round(px)));
  const y = Math.min(frame.height - 1, Math.max(0, Math.round(py)));
  const index = (y * frame.width + x) * 4;
  const red = frame.rgba[index] ?? 0;
  const green = frame.rgba[index + 1] ?? 0;
  const blue = frame.rgba[index + 2] ?? 0;
  return {
    luma: 0.2126 * red + 0.7152 * green + 0.0722 * blue,
    chroma: Math.max(red, green, blue) - Math.min(red, green, blue),
  };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
