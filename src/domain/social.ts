import { WEEK_MS, dayKey } from './clock';
import type { ChallengeDef, Clip, Person, SeasonalEvent, Session } from './types';

export interface BoardRow {
  userId: string;
  name: string;
  username: string;
  value: number;
  detail: string;
  sample?: boolean;
}

export function weeklyBoard(sessions: Session[], people: Person[], nowMs: number): BoardRow[] {
  return rank(people.map((person) => {
    const makes = sessions
      .filter((session) => session.userId === person.id && Date.parse(session.startedAt) >= nowMs - WEEK_MS)
      .reduce((sum, session) => sum + session.makes, 0);
    return row(person, makes, `${makes} makes`);
  }));
}

export function makesBoard(sessions: Session[], people: Person[]): BoardRow[] {
  return rank(people.map((person) => {
    const makes = sessions.filter((session) => session.userId === person.id).reduce((sum, session) => sum + session.makes, 0);
    return row(person, makes, `${makes} makes`);
  }));
}

export function trickBoard(clips: Clip[], people: Person[]): BoardRow[] {
  return rank(people.map((person) => {
    const score = clips.filter((clip) => clip.userId === person.id).reduce((sum, clip) => sum + clip.trickScore, 0);
    return row(person, score, `${score} pts`);
  }));
}

export function buildFeed(clips: Clip[], following: string[], selfId: string): Clip[] {
  const friends = new Set([selfId, ...following]);
  const heat = (clip: Clip) => clip.reactions.length * 2 + clip.comments.length;
  const top = [...clips].sort((a, b) => heat(b) - heat(a)).slice(0, 8);
  const topIds = new Set(top.map((clip) => clip.id));
  return [...clips]
    .filter((clip) => friends.has(clip.userId) || topIds.has(clip.id))
    .sort((a, b) => {
      const friendA = friends.has(a.userId) ? 1 : 0;
      const friendB = friends.has(b.userId) ? 1 : 0;
      if (friendA !== friendB) return friendB - friendA;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}

const DAILY_ROTATION: Omit<ChallengeDef, 'id'>[] = [
  {
    title: 'Far-line streak',
    description: 'Make 5 in a row from the three-point line or deeper.',
    kind: 'daily',
    metric: 'deep_streak',
    target: 5,
  },
  {
    title: 'Get to ten',
    description: 'Make 10 shots in any mode today.',
    kind: 'daily',
    metric: 'makes',
    target: 10,
  },
  {
    title: 'Volume day',
    description: 'Put up 20 attempts today.',
    kind: 'daily',
    metric: 'attempts',
    target: 20,
  },
  {
    title: 'Hear the net',
    description: 'Record 3 swishes today.',
    kind: 'daily',
    metric: 'swish',
    target: 3,
  },
];

export function dailyChallenges(now: Date): ChallengeDef[] {
  const key = dayKey(now);
  const index = hash(key) % DAILY_ROTATION.length;
  const primary = DAILY_ROTATION[0];
  const extra = DAILY_ROTATION[index === 0 ? 1 : index];
  return [
    { ...primary, id: `daily-${key}-far` },
    { ...extra, id: `daily-${key}-extra` },
  ];
}

export function challengeProgress(def: ChallengeDef, sessions: Session[], userId: string, now: Date): number {
  const key = dayKey(now);
  const shots = sessions
    .filter((session) => session.userId === userId && dayKey(new Date(session.startedAt)) === key)
    .flatMap((session) => session.shots);
  if (def.metric === 'makes') return shots.filter((shot) => shot.result === 'make').length;
  if (def.metric === 'attempts') return shots.length;
  if (def.metric === 'swish') return shots.filter((shot) => shot.tags.includes('swish')).length;
  return bestRun(shots, (shot) => shot.result === 'make' && (shot.distanceZone === 'three' || shot.distanceZone === 'deep'));
}

export function activityStreak(sessions: Session[], userId: string, today: Date): number {
  const days = new Set(
    sessions.filter((session) => session.userId === userId).map((session) => dayKey(new Date(session.startedAt))),
  );
  let cursor = startOfDay(today);
  if (!days.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - 86_400_000);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - 86_400_000);
  }
  return streak;
}

export function seasonalEvent(): SeasonalEvent {
  return {
    id: 'season-winter-classic',
    name: 'Winter Classic',
    description: 'A seasonal bracket for office and school leagues. Pairings open when the event starts.',
    sponsorName: '',
    sponsorLogoUrl: '',
    status: 'upcoming',
  };
}

function bestRun(shots: { result: string; distanceZone: string }[], ok: (shot: { result: string; distanceZone: string }) => boolean): number {
  let best = 0;
  let run = 0;
  for (const shot of shots) {
    if (ok(shot)) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best;
}

function row(person: Person, value: number, detail: string): BoardRow {
  return {
    userId: person.id,
    name: person.displayName,
    username: person.username,
    value,
    detail,
    sample: person.sample,
  };
}

function rank(rows: BoardRow[]): BoardRow[] {
  return [...rows].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

function hash(value: string): number {
  let total = 0;
  for (let index = 0; index < value.length; index += 1) total = (total + value.charCodeAt(index) * (index + 1)) % 997;
  return total;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
