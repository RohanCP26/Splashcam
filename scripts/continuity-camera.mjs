export const IPHONE_CAMERA_NAME = 'Rohans Iphone 17';

export function normalizeCameraLabel(label) {
  return String(label || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function pickContinuityCamera(devices, preferredName = IPHONE_CAMERA_NAME) {
  const videos = (devices || []).filter((device) => device && device.kind === 'videoinput' && device.deviceId);
  const want = normalizeCameraLabel(preferredName);
  const ranked = videos.map((device) => ({ device, label: normalizeCameraLabel(device.label) }));
  const named = ranked.find((item) => item.label === want || item.label.startsWith(`${want} `) || item.label.includes(want));
  if (named) return named.device;
  const iphone = ranked.find((item) => item.label.includes('iphone'));
  return iphone ? iphone.device : null;
}

export function findDarkBall(rgba, width, height) {
  if (width < 8 || height < 8) return null;
  const count = width * height;
  if (!rgba || rgba.length < count * 4) return null;
  const luma = new Uint8Array(count);
  const neutral = new Uint8Array(count);
  const hist = new Uint32Array(256);
  for (let i = 0; i < count; i += 1) {
    const offset = i * 4;
    const red = rgba[offset] ?? 0;
    const green = rgba[offset + 1] ?? 0;
    const blue = rgba[offset + 2] ?? 0;
    const tone = Math.max(0, Math.min(255, Math.round(0.2126 * red + 0.7152 * green + 0.0722 * blue)));
    luma[i] = tone;
    neutral[i] = Math.max(red, green, blue) - Math.min(red, green, blue) <= 48 ? 1 : 0;
    hist[tone] += 1;
  }
  let seen = 0;
  let median = 255;
  const halfway = count / 2;
  for (let bucket = 0; bucket < hist.length; bucket += 1) {
    seen += hist[bucket] ?? 0;
    if (seen >= halfway) {
      median = bucket;
      break;
    }
  }
  const threshold = Math.min(145, median - 18);
  if (threshold < 30) return null;
  const mask = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    if (neutral[i] && luma[i] <= threshold) mask[i] = 1;
  }
  const visited = new Uint8Array(count);
  let best = null;
  for (let start = 0; start < count; start += 1) {
    if (!mask[start] || visited[start]) continue;
    const stack = [start];
    visited[start] = 1;
    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    while (stack.length > 0) {
      const index = stack.pop();
      const x = index % width;
      const y = (index - x) / width;
      area += 1;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (x > 0 && mask[index - 1] && !visited[index - 1]) {
        visited[index - 1] = 1;
        stack.push(index - 1);
      }
      if (x + 1 < width && mask[index + 1] && !visited[index + 1]) {
        visited[index + 1] = 1;
        stack.push(index + 1);
      }
      if (y > 0 && mask[index - width] && !visited[index - width]) {
        visited[index - width] = 1;
        stack.push(index - width);
      }
      if (y + 1 < height && mask[index + width] && !visited[index + width]) {
        visited[index + width] = 1;
        stack.push(index + width);
      }
    }
    if (area < 8 || area > count * 0.42) continue;
    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const aspect = boxW / boxH;
    if (aspect < 0.62 || aspect > 1.62) continue;
    const fill = area / (boxW * boxH);
    if (fill < 0.5) continue;
    const roundness = Math.min(boxW, boxH) / Math.max(boxW, boxH);
    const score = fill * roundness * Math.sqrt(area);
    if (best && score <= best.score) continue;
    best = {
      score,
      cx: (sumX / area + 0.5) / width,
      cy: (sumY / area + 0.5) / height,
      radiusPx: Math.sqrt(area / Math.PI),
      confidence: Math.min(1, fill * roundness),
    };
  }
  if (!best) return null;
  return {
    cx: Math.round(best.cx * 1000) / 1000,
    cy: Math.round(best.cy * 1000) / 1000,
    radiusPx: best.radiusPx,
    confidence: Math.round(best.confidence * 100) / 100,
  };
}
