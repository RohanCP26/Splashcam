import { modeLabel } from './zones';
import type { Clip, GameMode } from './types';

export interface ShareCardInput {
  title: string;
  distanceFeet: number;
  zoneLabel: string;
  mode: GameMode;
  arcDegrees: number;
  makes?: number;
  attempts?: number;
  streak?: number;
  slowMo: boolean;
}

export function shareCaption(input: ShareCardInput): string {
  const parts = ['Splashcam', input.title, `${input.distanceFeet} ft`, modeLabel(input.mode)];
  if (input.makes !== undefined && input.attempts !== undefined) {
    parts.push(`${input.makes}/${input.attempts}`);
  }
  if (input.streak) parts.push(`${input.streak}-shot streak`);
  return parts.join(' · ');
}

export function shareCardFromClip(clip: Clip, session?: { makes: number; attempts: number; longestStreak: number }): ShareCardInput {
  return {
    title: clip.title,
    distanceFeet: clip.distanceFeet,
    zoneLabel: clip.distanceZone,
    mode: clip.mode,
    arcDegrees: clip.arcDegrees,
    makes: session?.makes,
    attempts: session?.attempts,
    streak: session?.longestStreak,
    slowMo: clip.slowMo.playbackRate < 1,
  };
}

/** Vertical 9:16 card for TikTok, Reels, and Shorts. */
export function buildShareSvg(input: ShareCardInput): string {
  const stat =
    input.makes !== undefined && input.attempts !== undefined ? `${input.makes}/${input.attempts}` : `${input.distanceFeet} ft`;
  const streak = input.streak ? `${input.streak} streak` : `${input.arcDegrees}° arc`;
  const slow = input.slowMo ? 'SLOW-MO · release to net' : 'Splashcam clip';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <rect width="1080" height="1920" fill="#101114"/>
  <circle cx="540" cy="760" r="280" fill="#C44912"/>
  <circle cx="540" cy="760" r="250" fill="#FF6A1A"/>
  <path d="M320 760c70-90 150-140 220-140s150 50 220 140" fill="none" stroke="#1A120C" stroke-width="14"/>
  <path d="M320 760c70 90 150 140 220 140s150-50 220-140" fill="none" stroke="#1A120C" stroke-width="14"/>
  <path d="M540 510c40 80 40 160 0 250c-40 80-40 160 0 250" fill="none" stroke="#1A120C" stroke-width="14"/>
  <text x="80" y="220" fill="#FF6A1A" font-family="Arial, Helvetica, sans-serif" font-size="42" font-weight="700" letter-spacing="8">SPLASHCAM</text>
  <text x="80" y="1120" fill="#F6F3EC" font-family="Arial, Helvetica, sans-serif" font-size="72" font-weight="700">${escapeXml(input.title)}</text>
  <text x="80" y="1220" fill="#F5C16C" font-family="Arial, Helvetica, sans-serif" font-size="48">${escapeXml(input.distanceFeet + ' FT · ' + input.zoneLabel.toUpperCase())}</text>
  <text x="80" y="1300" fill="#A0A6B0" font-family="Arial, Helvetica, sans-serif" font-size="40">${escapeXml(modeLabel(input.mode))}</text>
  <text x="80" y="1500" fill="#F6F3EC" font-family="Arial, Helvetica, sans-serif" font-size="96" font-weight="700">${escapeXml(stat)}</text>
  <text x="80" y="1580" fill="#3DDC97" font-family="Arial, Helvetica, sans-serif" font-size="42">${escapeXml(streak)}</text>
  <text x="80" y="1760" fill="#FF6A1A" font-family="Arial, Helvetica, sans-serif" font-size="36" letter-spacing="3">${escapeXml(slow)}</text>
</svg>`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
