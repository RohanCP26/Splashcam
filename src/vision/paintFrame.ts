import type { CameraFrame } from './distance';

type Rgb = [number, number, number];

export function paintFrame(options: {
  width: number;
  height: number;
  timestampMs?: number;
  background: Rgb;
  circles?: { cx: number; cy: number; radius: number; color: Rgb }[];
  rects?: { x: number; y: number; width: number; height: number; color: Rgb }[];
}): CameraFrame {
  const { width, height } = options;
  const rgba = new Uint8Array(width * height * 4);
  fill(rgba, width, height, options.background);
  for (const rect of options.rects ?? []) {
    const x0 = Math.max(0, Math.floor(rect.x));
    const y0 = Math.max(0, Math.floor(rect.y));
    const x1 = Math.min(width, Math.ceil(rect.x + rect.width));
    const y1 = Math.min(height, Math.ceil(rect.y + rect.height));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) write(rgba, width, x, y, rect.color);
    }
  }
  for (const circle of options.circles ?? []) {
    const radiusSq = circle.radius * circle.radius;
    const x0 = Math.max(0, Math.floor(circle.cx - circle.radius));
    const y0 = Math.max(0, Math.floor(circle.cy - circle.radius));
    const x1 = Math.min(width, Math.ceil(circle.cx + circle.radius));
    const y1 = Math.min(height, Math.ceil(circle.cy + circle.radius));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const dx = x + 0.5 - circle.cx;
        const dy = y + 0.5 - circle.cy;
        if (dx * dx + dy * dy <= radiusSq) write(rgba, width, x, y, circle.color);
      }
    }
  }
  return { width, height, rgba, timestampMs: options.timestampMs ?? 0 };
}

function fill(rgba: Uint8Array, width: number, height: number, color: Rgb) {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) write(rgba, width, x, y, color);
  }
}

function write(rgba: Uint8Array, width: number, x: number, y: number, color: Rgb) {
  const index = (y * width + x) * 4;
  rgba[index] = color[0];
  rgba[index + 1] = color[1];
  rgba[index + 2] = color[2];
  rgba[index + 3] = 255;
}
