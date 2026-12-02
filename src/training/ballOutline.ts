export interface FrameSize {
  width: number;
  height: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

export interface Letterbox {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
}

export interface BallOutline {
  cx: number;
  cy: number;
  radius: number;
}

export interface BallMark {
  cx: number;
  cy: number;
  radiusPx: number;
}

/** object-fit: contain. The frame is scaled uniformly and centered in the view. */
export function letterboxContain(frame: FrameSize, view: ViewSize): Letterbox | null {
  if (!(frame.width > 0) || !(frame.height > 0) || !(view.width > 0) || !(view.height > 0)) return null;
  const scale = Math.min(view.width / frame.width, view.height / frame.height);
  const width = frame.width * scale;
  const height = frame.height * scale;
  return {
    x: (view.width - width) / 2,
    y: (view.height - height) / 2,
    width,
    height,
    scale,
  };
}

/**
 * Maps a ball from the decoded frame onto the letterboxed preview.
 * `cx` and `cy` are 0–1 across the frame. `radiusPx` is in frame pixels.
 * A missing frame, view, or ball returns null so the outline is not invented.
 */
export function ballOutlinePosition(
  frame: FrameSize | null | undefined,
  view: ViewSize | null | undefined,
  ball: BallMark | null | undefined,
): BallOutline | null {
  if (!frame || !view || !ball) return null;
  if (!Number.isFinite(ball.cx) || !Number.isFinite(ball.cy) || !(ball.radiusPx > 0)) return null;
  const box = letterboxContain(frame, view);
  if (!box) return null;
  return {
    cx: box.x + ball.cx * box.width,
    cy: box.y + ball.cy * box.height,
    radius: ball.radiusPx * box.scale,
  };
}
