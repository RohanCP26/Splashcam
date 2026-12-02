export const TRAINING_VIEWER_PORT = 8791;

export function hostFromDevServer(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
  return match?.[1] ?? null;
}

export function trainingViewerHost(candidates: Array<string | null | undefined>, fallback = '127.0.0.1'): string {
  for (const candidate of candidates) {
    const host = hostFromDevServer(candidate);
    if (host) return host;
  }
  return fallback;
}

export function trainingViewerHttpUrl(host: string, port = TRAINING_VIEWER_PORT): string {
  return `http://${host}:${port}`;
}

export function trainingViewerSocketUrl(host: string, port = TRAINING_VIEWER_PORT): string {
  return `ws://${host}:${port}/live?role=phone`;
}
