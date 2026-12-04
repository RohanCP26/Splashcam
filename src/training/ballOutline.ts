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

/** The green circle stays off, and the percentage stays at 0, once the ball covers this much of the frame. */
export const MAX_SHOWN_BALL_AREA = 0.5;

export interface TrainingMark {
  outline: BallOutline | null;
  percent: number;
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

/**
 * Training readout. The percentage is above 0 only together with a green circle
 * on the screen, and that circle is drawn only for an object smaller than half the frame.
 */
export function shownTrainingMark(
  frame: FrameSize | null | undefined,
  view: ViewSize | null | undefined,
  ball: BallMark | null | undefined,
  confidence: number | null | undefined,
): TrainingMark {
  const outline = ballOutlinePosition(frame, view, ball);
  if (!frame || !view || !ball || !outline) return { outline: null, percent: 0 };
  if (ballAreaFraction(frame, ball.radiusPx) >= MAX_SHOWN_BALL_AREA) return { outline: null, percent: 0 };
  if (!circleMeetsScreen(outline, view)) return { outline: null, percent: 0 };
  return { outline, percent: percentFromConfidence(confidence) };
}

function ballAreaFraction(frame: FrameSize, radiusPx: number): number {
  const frameArea = frame.width * frame.height;
  if (!(frameArea > 0) || !(radiusPx > 0)) return 1;
  return (Math.PI * radiusPx * radiusPx) / frameArea;
}

function circleMeetsScreen(outline: BallOutline, view: ViewSize): boolean {
  if (!(view.width > 0) || !(view.height > 0) || !(outline.radius > 0)) return false;
  return (
    outline.cx + outline.radius > 0 &&
    outline.cy + outline.radius > 0 &&
    outline.cx - outline.radius < view.width &&
    outline.cy - outline.radius < view.height
  );
}

function percentFromConfidence(confidence: number | null | undefined): number {
  if (confidence == null || !Number.isFinite(confidence) || confidence <= 0) return 0;
  return Math.round(Math.min(1, confidence) * 100);
}
