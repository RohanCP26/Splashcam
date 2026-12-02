import { WEEK_MS } from './clock';
import type { DistanceZone, Session, ShotResult } from './types';
import { ZONE_LABEL, ZONE_ORDER } from './zones';

export interface ZoneLine {
  zone: DistanceZone;
  label: string;
  makes: number;
  attempts: number;
  percentage: number | null;
}

export interface BestSession {
  id: string;
  makes: number;
  attempts: number;
  percentage: number;
  startedAt: string;
}

export interface ChartShot {
  x: number;
  y: number;
  result: ShotResult;
}

export interface StatsSummary {
  attempts: number;
  makes: number;
  percentage: number | null;
  zones: ZoneLine[];
  averageArc: number | null;
  releaseConsistency: number | null;
  longestMakeFeet: number | null;
  longestStreak: number;
  bestSession: BestSession | null;
  chartShots: ChartShot[];
}

export type StatsFilter =
  | { range: 'all' }
  | { range: 'week'; nowMs: number }
  | { range: 'session'; sessionId: string };

export function percent(makes: number, attempts: number): number | null {
  if (attempts <= 0) return null;
  return Math.round((makes / attempts) * 1000) / 10;
}

export function summarize(sessions: Session[], filter: StatsFilter): StatsSummary {
  const picked = sessions.filter((session) => matchesFilter(session, filter));
  const shots = picked.flatMap((session) => session.shots);
  const makes = shots.filter((shot) => shot.result === 'make').length;
  const zones = ZONE_ORDER.map((zone) => {
    const inZone = shots.filter((shot) => shot.distanceZone === zone);
    const zoneMakes = inZone.filter((shot) => shot.result === 'make').length;
    return {
      zone,
      label: ZONE_LABEL[zone],
      makes: zoneMakes,
      attempts: inZone.length,
      percentage: percent(zoneMakes, inZone.length),
    };
  });
  const arcs = shots.map((shot) => shot.arcDegrees).filter((value) => Number.isFinite(value));
  const releases = shots.map((shot) => shot.releaseConsistency).filter((value) => Number.isFinite(value));
  const madeDistances = shots.filter((shot) => shot.result === 'make').map((shot) => shot.distanceFeet);
  let best: BestSession | null = null;
  for (const session of picked) {
    if (session.attempts < 5) continue;
    const pct = percent(session.makes, session.attempts);
    if (pct === null) continue;
    const candidate = {
      id: session.id,
      makes: session.makes,
      attempts: session.attempts,
      percentage: pct,
      startedAt: session.startedAt,
    };
    if (
      !best ||
      candidate.percentage > best.percentage ||
      (candidate.percentage === best.percentage && candidate.makes > best.makes)
    ) {
      best = candidate;
    }
  }
  return {
    attempts: shots.length,
    makes,
    percentage: percent(makes, shots.length),
    zones,
    averageArc: mean(arcs),
    releaseConsistency: mean(releases),
    longestMakeFeet: madeDistances.length ? Math.max(...madeDistances) : null,
    longestStreak: picked.reduce((max, session) => Math.max(max, session.longestStreak), 0),
    bestSession: best,
    chartShots: shots.map((shot) => ({ x: shot.courtX, y: shot.courtY, result: shot.result })),
  };
}

function matchesFilter(session: Session, filter: StatsFilter): boolean {
  if (filter.range === 'all') return true;
  if (filter.range === 'session') return session.id === filter.sessionId;
  return Date.parse(session.startedAt) >= filter.nowMs - WEEK_MS;
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round((total / values.length) * 10) / 10;
}
