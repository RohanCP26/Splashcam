import { buildBracket } from './bracket';
import { clipFromShot } from './highlights';
import { createId } from './id';
import { buildShot, recomputeSession } from './shots';
import type { Clip, Person, Session, ShotResult, SplashDb } from './types';
import type { ShotEvent } from '../detection/ShotDetector';
import { ZONE_ORDER, randomCourtPoint } from './zones';

const PEOPLE: Person[] = [
  {
    id: 'person_maya',
    displayName: 'Maya Chen',
    username: 'maya',
    ageBracket: '18_24',
    skillLevel: 'advanced',
    region: 'Brooklyn',
    sample: true,
  },
  {
    id: 'person_jordan',
    displayName: 'Jordan Ellis',
    username: 'jordan',
    ageBracket: '13_17',
    skillLevel: 'intermediate',
    region: 'Queens',
    sample: true,
  },
  {
    id: 'person_priya',
    displayName: 'Priya Shah',
    username: 'priya',
    ageBracket: '25_34',
    skillLevel: 'elite',
    region: 'Jersey City',
    sample: true,
  },
  {
    id: 'person_chris',
    displayName: 'Chris Alvarez',
    username: 'chris',
    ageBracket: '18_24',
    skillLevel: 'beginner',
    region: 'Brooklyn',
    sample: true,
  },
];

export function createInitialDb(nowMs: number): SplashDb {
  const sessions: Session[] = [];
  const clips: Clip[] = [];
  PEOPLE.forEach((person, personIndex) => {
    const rng = mulberry32(1000 + personIndex * 97);
    const session = sampleSession(person, nowMs - (personIndex + 1) * 86_400_000, rng);
    sessions.push(session);
    for (const shot of session.shots) {
      const clip = clipFromShot(shot, session);
      if (!clip) continue;
      clip.sample = true;
      if (personIndex === 0 && clips.filter((item) => item.userId === person.id).length === 0) {
        clip.reactions = [
          { id: createId('react'), userId: 'person_jordan', emoji: 'fire', createdAt: shot.recordedAt },
        ];
        clip.comments = [
          { id: createId('comment'), userId: 'person_priya', text: 'Clean release.', createdAt: shot.recordedAt },
        ];
      }
      clips.push(clip);
    }
  });

  return {
    version: 1,
    profile: null,
    profiles: [],
    people: PEOPLE,
    sessions,
    clips,
    leagues: [
      {
        id: 'league_sample_office',
        name: 'Lunch League',
        kind: 'office',
        sponsorName: 'Court Side Coffee',
        sponsorLogoUrl: '',
        memberIds: PEOPLE.map((person) => person.id),
        slots: buildBracket(PEOPLE.map((person) => person.id)),
        createdAt: new Date(nowMs - 3 * 86_400_000).toISOString(),
      },
    ],
    headToHeads: [],
    training: [],
  };
}

function sampleSession(person: Person, startedMs: number, rng: () => number): Session {
  const id = `session_${person.username}`;
  const startedAt = new Date(startedMs).toISOString();
  const count = 8 + Math.floor(rng() * 5);
  const shots = Array.from({ length: count }, (_, index) => {
    const zone = ZONE_ORDER[Math.floor(rng() * ZONE_ORDER.length)];
    const point = randomCourtPoint(zone, rng);
    const result: ShotResult = rng() < 0.46 ? 'make' : 'miss';
    const event: ShotEvent = {
      timestampMs: (index + 1) * 4000,
      result,
      distanceZone: zone,
      distanceFeet: point.distanceFeet,
      arcDegrees: Math.round((38 + rng() * 16) * 10) / 10,
      releaseConsistency: Math.round(45 + rng() * 50),
      swish: result === 'make' && rng() < 0.3,
      bank: result === 'make' && rng() < 0.15,
      trick: person.username === 'priya' && result === 'make' && index === 0,
      courtX: point.courtX,
      courtY: point.courtY,
      releaseTimestampMs: (index + 1) * 4000,
      netTimestampMs: (index + 1) * 4000 + 700,
    };
    const shot = buildShot({
      sessionId: id,
      index,
      recordedAt: new Date(startedMs + event.timestampMs).toISOString(),
      event,
      zone,
      distanceFeet: point.distanceFeet,
      courtX: point.courtX,
      courtY: point.courtY,
      buzzerEligible: false,
      pointsAwarded: result === 'make' ? 1 : 0,
      videoUri: null,
    });
    if (event.trick) shot.trickDifficulty = 4;
    shot.tags = shot.tags.includes('trick') || event.trick ? Array.from(new Set([...shot.tags, 'trick'])) : shot.tags;
    return shot;
  });
  return recomputeSession({
    id,
    userId: person.id,
    mode: 'free_shoot',
    startedAt,
    endedAt: new Date(startedMs + count * 4000).toISOString(),
    durationMs: count * 4000,
    shots,
    makes: 0,
    attempts: 0,
    longestStreak: 0,
    points: 0,
    letters: 0,
    completed: true,
    videoUri: null,
  });
}

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
