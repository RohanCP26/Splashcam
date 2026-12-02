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
const MAX_CHROMA = 48;

/**
 * Finds a black or grey ball. Color is not used: the ball has to be darker than
 * the scene, nearly neutral, and round. Distance comes from how wide it appears.
 */
export function findBall(frame: CameraFrame, hint: BallHint | null = null): BallSighting | null {
  if (frame.width < 8 || frame.height < 8 || frame.rgba.length < frame.width * frame.height * 4) return null;

  const gridW = Math.min(frame.width, MAX_ANALYSIS_WIDTH);
  const scale = frame.width / gridW;
  const gridH = Math.max(1, Math.round(frame.height / scale));
  const count = gridW * gridH;
  const luma = new Uint8Array(count);
  const neutral = new Uint8Array(count);
  const hist = new Uint32Array(256);

  for (let gy = 0; gy < gridH; gy += 1) {
    for (let gx = 0; gx < gridW; gx += 1) {
      const sample = readPixel(frame, (gx + 0.5) * scale - 0.5, (gy + 0.5) * scale - 0.5);
      const bucket = Math.max(0, Math.min(255, Math.round(sample.luma)));
      const index = gy * gridW + gx;
      luma[index] = bucket;
      neutral[index] = sample.chroma <= MAX_CHROMA ? 1 : 0;
      hist[bucket] += 1;
    }
  }

  const median = histogramMedian(hist, count);
  const threshold = Math.min(145, median - 18);
  if (threshold < 30) return null;

  const mask = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    if (neutral[i] && luma[i] <= threshold) mask[i] = 1;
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
  if (blob.area < 8 || blob.area > gridW * gridH * 0.42) return null;
  const boxW = blob.maxX - blob.minX + 1;
  const boxH = blob.maxY - blob.minY + 1;
  const aspect = boxW / boxH;
  if (aspect < 0.62 || aspect > 1.62) return null;
  const fill = blob.area / (boxW * boxH);
  if (fill < 0.5) return null;

  const roundness = Math.min(boxW, boxH) / Math.max(boxW, boxH);
  const cx = (blob.sumX / blob.area + 0.5) / gridW;
  const cy = (blob.sumY / blob.area + 0.5) / gridH;
  let score = fill * roundness * Math.sqrt(blob.area);
  if (hint) {
    const distance = Math.hypot(cx - hint.cx, cy - hint.cy);
    if (distance < 0.22) score *= 1.35;
  }

  const radiusPx = Math.sqrt(blob.area / Math.PI) * scale;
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

function histogramMedian(hist: Uint32Array, count: number): number {
  const halfway = count / 2;
  let seen = 0;
  for (let bucket = 0; bucket < hist.length; bucket += 1) {
    seen += hist[bucket] ?? 0;
    if (seen >= halfway) return bucket;
  }
  return 255;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
