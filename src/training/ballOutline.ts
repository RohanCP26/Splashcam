export interface FrameSize {
  width: number;
  height: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

/** Visible mapping of a frame that fills the preview with object-fit: cover. */
export interface CoverBox {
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

/** Edges for a preview that fills its screen. No width, height, or aspect ratio. */
export interface CameraLayout {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Training preview layout. The decoded frame and the ball are ignored so the
 * camera ratio stays fixed while the outline moves.
 */
export function trainingCameraLayout(
  frame?: FrameSize | null,
  ball?: BallMark | null,
): CameraLayout {
  void frame;
  void ball;
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

/**
 * object-fit: cover. The frame is scaled uniformly, centered, and cropped to
 * the view. `x` and `y` are negative on the axis that is cropped.
 */
export function coverFrame(frame: FrameSize, view: ViewSize): CoverBox | null {
  if (!(frame.width > 0) || !(frame.height > 0) || !(view.width > 0) || !(view.height > 0)) return null;
  const scale = Math.max(view.width / frame.width, view.height / frame.height);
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
 * Maps a ball from the decoded frame onto the existing preview rectangle.
 * The camera already fills that rectangle and crops (cover), so the circle
 * uses the same visible crop. `cx` and `cy` are 0–1 across the frame.
 * `radiusPx` is in frame pixels. A missing frame, view, or ball returns null.
 */
export function ballOutlinePosition(
  frame: FrameSize | null | undefined,
  view: ViewSize | null | undefined,
  ball: BallMark | null | undefined,
): BallOutline | null {
  if (!frame || !view || !ball) return null;
  if (!Number.isFinite(ball.cx) || !Number.isFinite(ball.cy) || !(ball.radiusPx > 0)) return null;
  const box = coverFrame(frame, view);
  if (!box) return null;
  return {
    cx: box.x + ball.cx * box.width,
    cy: box.y + ball.cy * box.height,
    radius: ball.radiusPx * box.scale,
  };
}
