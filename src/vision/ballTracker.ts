import { distanceFeetFromDiameter, type CameraFrame } from './distance';

export interface BallHint {
  cx: number;
  cy: number;
  radiusPx?: number;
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

  const circled = findCircledBall(frame, hint);
  if (circled) return circled;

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

const CIRCLE_GRID_WIDTH = 200;

/**
 * The bed is the same neutral grey as the Wilson band, so a flood fill swallows the ball.
 * A circle is the ball when its outline is round and the leather inside is the warm grey
 * band plus the darker panels. Blue cloth and the tower fan fail that color check.
 * An accepted circle is reported at full confidence so the outline does not flicker.
 */
function findCircledBall(frame: CameraFrame, hint: BallHint | null): BallSighting | null {
  if (frame.width < 64 || frame.height < 64) return null;
  const grid = buildCircleGrid(frame);
  const seeds = circleSeeds(grid);
  let best: { score: number; cx: number; cy: number; radius: number } | null = null;
  const seen: { cx: number; cy: number; radius: number }[] = [];
  if (hint?.radiusPx && hint.radiusPx >= 17) {
    const stuck = refineCircle(frame, hint.cx * frame.width, hint.cy * frame.height, hint.radiusPx);
    if (stuck) {
      seen.push(stuck);
      best = { ...stuck, score: stuck.score * 1.8 };
    }
  }
  for (const seed of seeds) {
    const fx = (seed.x + 0.5) * grid.scale;
    const fy = (seed.y + 0.5) * grid.scale;
    const fr = seed.r * grid.scale;
    if (seen.some((other) => Math.hypot(other.cx - fx, other.cy - fy) < Math.min(other.radius, fr))) continue;
    const fit = refineCircle(frame, fx, fy, fr);
    if (!fit) continue;
    seen.push(fit);
    let score = fit.score;
    if (hint) {
      const distance = Math.hypot(fit.cx / frame.width - hint.cx, fit.cy / frame.height - hint.cy);
      if (distance < 0.16) score *= 1.45;
    }
    if (!best || score > best.score) best = { ...fit, score };
  }
  if (!best) return null;
  return {
    cx: round3(best.cx / frame.width),
    cy: round3(best.cy / frame.height),
    radiusPx: best.radius,
    distanceFeet: distanceFeetFromDiameter(best.radius * 2, frame.width),
    confidence: 1,
  };
}

interface CircleGrid {
  width: number;
  height: number;
  scale: number;
  luma: Float32Array;
  chroma: Uint8Array;
  warm: Int16Array;
  mag: Float32Array;
  dirX: Float32Array;
  dirY: Float32Array;
}

function buildCircleGrid(frame: CameraFrame): CircleGrid {
  const width = Math.min(frame.width, CIRCLE_GRID_WIDTH);
  const scale = frame.width / width;
  const height = Math.max(1, Math.round(frame.height / scale));
  const count = width * height;
  const luma = new Float32Array(count);
  const chroma = new Uint8Array(count);
  const warm = new Int16Array(count);
  for (let gy = 0; gy < height; gy += 1) {
    for (let gx = 0; gx < width; gx += 1) {
      const x = Math.min(frame.width - 1, Math.max(0, Math.round((gx + 0.5) * scale - 0.5)));
      const y = Math.min(frame.height - 1, Math.max(0, Math.round((gy + 0.5) * scale - 0.5)));
      const index = (y * frame.width + x) * 4;
      const red = frame.rgba[index] ?? 0;
      const green = frame.rgba[index + 1] ?? 0;
      const blue = frame.rgba[index + 2] ?? 0;
      const cell = gy * width + gx;
      luma[cell] = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      chroma[cell] = Math.max(red, green, blue) - Math.min(red, green, blue);
      warm[cell] = red - blue;
    }
  }
  const mag = new Float32Array(count);
  const dirX = new Float32Array(count);
  const dirY = new Float32Array(count);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const gx =
        -luma[i - width - 1] +
        luma[i - width + 1] -
        2 * luma[i - 1] +
        2 * luma[i + 1] -
        luma[i + width - 1] +
        luma[i + width + 1];
      const gy =
        -luma[i - width - 1] -
        2 * luma[i - width] -
        luma[i - width + 1] +
        luma[i + width - 1] +
        2 * luma[i + width] +
        luma[i + width + 1];
      const strength = Math.hypot(gx, gy);
      mag[i] = strength;
      if (strength > 0) {
        dirX[i] = gx / strength;
        dirY[i] = gy / strength;
      }
    }
  }
  return { width, height, scale, luma, chroma, warm, mag, dirX, dirY };
}

function circleSeeds(grid: CircleGrid): { x: number; y: number; r: number; votes: number }[] {
  const { width, height, mag, dirX, dirY } = grid;
  const edges: { x: number; y: number; c: number; s: number }[] = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const strength = mag[i] ?? 0;
      if (strength < 26) continue;
      edges.push({ x, y, c: dirX[i] ?? 0, s: dirY[i] ?? 0 });
    }
  }
  const rMin = 4;
  const rMax = Math.min(52, Math.floor(Math.min(width, height) * 0.28));
  const acc = new Uint16Array((rMax + 1) * width * height);
  for (const edge of edges) {
    for (let r = rMin; r <= rMax; r += 1) {
      for (const sign of [-1, 1]) {
        const cx = Math.round(edge.x + sign * r * edge.c);
        const cy = Math.round(edge.y + sign * r * edge.s);
        if (cx < 1 || cy < 1 || cx >= width - 1 || cy >= height - 1) continue;
        acc[(r * height + cy) * width + cx] += 1;
      }
    }
  }
  const seeds: { x: number; y: number; r: number; votes: number }[] = [];
  for (let r = rMin; r <= rMax; r += 1) {
    for (let y = 2; y < height - 2; y += 1) {
      for (let x = 2; x < width - 2; x += 1) {
        const votes = acc[(r * height + y) * width + x] ?? 0;
        if (votes < Math.max(6, r * 0.35)) continue;
        let local = true;
        for (let dy = -1; dy <= 1 && local; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if ((acc[(r * height + y + dy) * width + x + dx] ?? 0) > votes) local = false;
          }
        }
        if (local) seeds.push({ x, y, r, votes });
      }
    }
  }
  seeds.sort((a, b) => b.votes - a.votes);
  const kept: { x: number; y: number; r: number; votes: number }[] = [];
  for (const seed of seeds) {
    if (kept.some((other) => Math.hypot(other.x - seed.x, other.y - seed.y) < Math.min(other.r, seed.r))) continue;
    const rough = roughWilson(grid, seed.x, seed.y, seed.r);
    if (rough <= 0) continue;
    kept.push(seed);
    if (kept.length >= 8) break;
  }
  return kept;
}

/** Cheap gate on the analysis grid. The precise color check happens on the original pixels. */
function roughWilson(grid: CircleGrid, cx: number, cy: number, r: number): number {
  let disk = 0;
  let black = 0;
  let grey = 0;
  let blackLuma = 0;
  let greyWarm = 0;
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) continue;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r * r) continue;
      disk += 1;
      const i = y * grid.width + x;
      const chroma = grid.chroma[i] ?? 0;
      const luma = grid.luma[i] ?? 0;
      if (chroma > 34 || luma > 190) continue;
      if (luma <= 68) {
        black += 1;
        blackLuma += luma;
      } else if (luma >= 74) {
        grey += 1;
        greyWarm += grid.warm[i] ?? 0;
      }
    }
  }
  if (disk < 12 || grey < 4 || black < 4) return 0;
  if (greyWarm / grey < 4) return 0;
  if (blackLuma / black > 52) return 0;
  const visible = (black + grey) / disk;
  if (visible < 0.28) return 0;
  return (Math.min(black, grey) / (black + grey)) * visible * Math.sqrt(r);
}

function refineCircle(
  frame: CameraFrame,
  cx: number,
  cy: number,
  radius: number,
): { score: number; cx: number; cy: number; radius: number } | null {
  let peak = 0;
  let chosenRadius = 0;
  const radii = radiusChoices(radius, Math.min(frame.width, frame.height));
  for (const nextRadius of radii) {
    const score = wilsonScore(frame, cx, cy, nextRadius);
    if (score <= 0) continue;
    if (score > peak) peak = score;
    if (chosenRadius === 0 || score > peak * 0.999 || (nextRadius > chosenRadius && score >= peak * 0.58)) {
      chosenRadius = nextRadius;
    }
  }
  if (chosenRadius === 0) return null;
  const best = { score: peak, cx, cy, radius: chosenRadius };
  let snapped = best;
  for (const dy of [-6, -3, 0, 3, 6]) {
    for (const dx of [-6, -3, 0, 3, 6]) {
      if (dx === 0 && dy === 0) continue;
      const score = wilsonScore(frame, best.cx + dx, best.cy + dy, best.radius);
      if (score > snapped.score * 1.04) snapped = { score, cx: best.cx + dx, cy: best.cy + dy, radius: best.radius };
    }
  }
  const grown = growLeather(frame, snapped.cx, snapped.cy, snapped.radius);
  if (grown > snapped.radius + 2) {
    const score = wilsonScore(frame, snapped.cx, snapped.cy, grown);
    if (score > 0) return { score: Math.max(snapped.score, score), cx: snapped.cx, cy: snapped.cy, radius: grown };
  }
  return snapped;
}

/** Walk outward while the ring is still black leather and the warm grey band. */
function growLeather(frame: CameraFrame, cx: number, cy: number, radius: number): number {
  let current = radius;
  const maxRadius = Math.min(frame.width, frame.height) * 0.46;
  while (current + 6 <= maxRadius) {
    if (!annulusIsLeather(frame, cx, cy, current, current + 6)) break;
    current += 6;
  }
  return current;
}

function annulusIsLeather(frame: CameraFrame, cx: number, cy: number, inner: number, outer: number): boolean {
  const centerX = Math.round(cx);
  const centerY = Math.round(cy);
  const innerLimit = inner * inner;
  const outerLimit = outer * outer;
  let total = 0;
  let black = 0;
  let grey = 0;
  const step = outer > 48 ? 2 : 1;
  for (let y = centerY - Math.ceil(outer); y <= centerY + outer; y += step) {
    if (y < 0 || y >= frame.height) continue;
    for (let x = centerX - Math.ceil(outer); x <= centerX + outer; x += step) {
      if (x < 0 || x >= frame.width) continue;
      const dx = x - centerX;
      const dy = y - centerY;
      const distance = dx * dx + dy * dy;
      if (distance < innerLimit || distance > outerLimit) continue;
      total += 1;
      const index = (y * frame.width + x) * 4;
      const red = frame.rgba[index] ?? 0;
      const green = frame.rgba[index + 1] ?? 0;
      const blue = frame.rgba[index + 2] ?? 0;
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      if (chroma > 32 || luma > 188) continue;
      if (luma <= 66) black += 1;
      else if (luma >= 74) grey += 1;
    }
  }
  if (total < 12) return false;
  // A black panel at the rim is still the ball. The comforter outside it is grey without that dark leather.
  return black / total >= 0.12 && (black + grey) / total >= 0.6;
}

function radiusChoices(radius: number, minSide: number): number[] {
  const low = Math.max(8, radius * 0.75);
  const high = Math.min(minSide * 0.26, Math.max(radius * 3.1, radius + 24));
  const choices: number[] = [];
  for (let r = low; r <= high; r += Math.max(2, radius * 0.12)) choices.push(r);
  if (!choices.includes(radius)) choices.push(radius);
  return choices;
}

/**
 * Full-resolution check. Wilson grey is warm (red above blue). The black panels are
 * darker than the fan base and the rug. A hand over the logo still leaves both colors
 * around the rim, which is the held-ball case.
 */
function wilsonScore(frame: CameraFrame, cx: number, cy: number, radius: number): number {
  if (radius < 17) return 0;
  const r = Math.round(radius);
  const centerX = Math.round(cx);
  const centerY = Math.round(cy);
  let disk = 0;
  let black = 0;
  let grey = 0;
  let blackLuma = 0;
  let greyWarm = 0;
  let greyChroma = 0;
  let blackX = 0;
  let blackY = 0;
  let greyX = 0;
  let greyY = 0;
  let inner = 0;
  let innerGrey = 0;
  let skin = 0;
  const step = r > 28 ? 2 : 1;
  const innerLimit = (0.55 * r) * (0.55 * r);
  for (let y = centerY - r; y <= centerY + r; y += step) {
    if (y < 0 || y >= frame.height) continue;
    for (let x = centerX - r; x <= centerX + r; x += step) {
      if (x < 0 || x >= frame.width) continue;
      const dx = x - centerX;
      const dy = y - centerY;
      if (dx * dx + dy * dy > r * r) continue;
      disk += 1;
      const index = (y * frame.width + x) * 4;
      const red = frame.rgba[index] ?? 0;
      const green = frame.rgba[index + 1] ?? 0;
      const blue = frame.rgba[index + 2] ?? 0;
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue);
      const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      const inside = dx * dx + dy * dy <= innerLimit;
      if (inside) inner += 1;
      if (chroma > 45 && luma > 60 && luma < 190) skin += 1;
      if (chroma > 32 || luma > 188) continue;
      if (luma <= 66) {
        black += 1;
        blackLuma += luma;
        blackX += x;
        blackY += y;
      } else if (luma >= 74) {
        grey += 1;
        greyWarm += red - blue;
        greyChroma += chroma;
        greyX += x;
        greyY += y;
        if (inside) innerGrey += 1;
      }
    }
  }
  if (disk < 20 || black < 4 || grey < 4) return 0;
  if (greyWarm / grey < 10) return 0;
  if (greyChroma / grey > 28) return 0;
  if (blackLuma / black > 41) return 0;
  const visible = (black + grey) / disk;
  const blackFraction = black / (black + grey);
  const greyFraction = grey / (black + grey);
  const balance = Math.min(blackFraction, greyFraction);
  const greyOffset = Math.hypot(greyX / grey - centerX, greyY / grey - centerY) / r;
  const blackOffset = Math.hypot(blackX / black - centerX, blackY / black - centerY) / r;
  const innerGreyFraction = innerGrey / Math.max(1, inner);
  const { ring, cover } = ringStrength(frame, centerX, centerY, r);
  const open =
    visible >= 0.71 &&
    innerGreyFraction >= 0.12 &&
    blackFraction >= 0.14 &&
    greyFraction >= 0.16 &&
    greyOffset <= 0.52 &&
    blackOffset <= 0.58 &&
    cover >= 0.2;
  const held =
    r >= 22 &&
    visible >= 0.28 &&
    visible <= 0.55 &&
    blackFraction >= 0.24 &&
    greyFraction >= 0.22 &&
    cover >= 0.4 &&
    ring >= 28 &&
    greyOffset <= 0.7 &&
    blackOffset <= 0.65;
  if (!open && !held) return 0;
  // The grey band crosses the middle of the ball. A shoe or a rug stripe keeps its light pixels at the rim.
  // A hand over the ball leaves skin in the circle, which separates that ball from the black fan.
  const skinFraction = skin / disk;
  const hand = held ? 1 + skinFraction * 3.5 : 1;
  return Math.sqrt(ring) * (0.3 + balance) * innerGreyFraction ** 1.15 * (0.45 + cover) * hand;
}

function ringStrength(frame: CameraFrame, cx: number, cy: number, radius: number): { ring: number; cover: number } {
  const steps = Math.max(28, radius * 2);
  let sum = 0;
  let strong = 0;
  let samples = 0;
  for (let step = 0; step < steps; step += 1) {
    const angle = (step / steps) * Math.PI * 2;
    const x = Math.round(cx + radius * Math.cos(angle));
    const y = Math.round(cy + radius * Math.sin(angle));
    if (x < 1 || y < 1 || x >= frame.width - 1 || y >= frame.height - 1) continue;
    const edge = sobelLuma(frame, x, y);
    sum += edge;
    samples += 1;
    if (edge > 40) strong += 1;
  }
  if (!samples) return { ring: 0, cover: 0 };
  return { ring: sum / samples, cover: strong / samples };
}

function sobelLuma(frame: CameraFrame, x: number, y: number): number {
  const at = (px: number, py: number) => {
    const index = (py * frame.width + px) * 4;
    const red = frame.rgba[index] ?? 0;
    const green = frame.rgba[index + 1] ?? 0;
    const blue = frame.rgba[index + 2] ?? 0;
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const gx = -at(x - 1, y - 1) + at(x + 1, y - 1) - 2 * at(x - 1, y) + 2 * at(x + 1, y) - at(x - 1, y + 1) + at(x + 1, y + 1);
  const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
  return Math.hypot(gx, gy);
}
