import { createId } from './id';
import { isHighlight } from './shots';
import type { Clip, Session, Shot } from './types';

export function highlightTitle(shot: Shot): string {
  const feet = `${shot.distanceFeet} ft`;
  if (shot.tags.includes('buzzer_beater')) return `Buzzer-beater from ${feet}`;
  if (shot.tags.includes('trick')) return `Trick shot · ${feet}`;
  if (shot.tags.includes('swish')) return `Swish from ${feet}`;
  if (shot.tags.includes('bank')) return `Bank from ${feet}`;
  if (shot.tags.includes('long_range')) return `Long-range make · ${feet}`;
  return `Make from ${feet}`;
}

export function trickScoreFor(shot: Pick<Shot, 'trickDifficulty' | 'tags'>): number {
  if (!shot.tags.includes('trick')) return 0;
  const difficulty = shot.trickDifficulty ?? 3;
  const swishBonus = shot.tags.includes('swish') ? 2 : 0;
  return difficulty * 10 + swishBonus;
}

export function clipFromShot(shot: Shot, session: Session): Clip | null {
  if (!isHighlight(shot)) return null;
  return {
    id: createId('clip'),
    userId: session.userId,
    sessionId: session.id,
    shotId: shot.id,
    title: highlightTitle(shot),
    createdAt: shot.recordedAt,
    tags: shot.tags,
    distanceFeet: shot.distanceFeet,
    distanceZone: shot.distanceZone,
    arcDegrees: shot.arcDegrees,
    mode: session.mode,
    reactions: [],
    comments: [],
    trickDifficulty: shot.trickDifficulty,
    trickScore: trickScoreFor(shot),
    slowMo: shot.slowMo,
    videoUri: session.videoUri,
    videoSegment: shot.videoSegment,
  };
}

export function syncSessionClips(clips: Clip[], session: Session): Clip[] {
  const previous = new Map(clips.filter((clip) => clip.sessionId === session.id).map((clip) => [clip.shotId, clip]));
  const kept = clips.filter((clip) => clip.sessionId !== session.id);
  const next = session.shots.flatMap((shot) => {
    const created = clipFromShot(shot, session);
    if (!created) return [];
    const prior = previous.get(shot.id);
    if (!prior) return [created];
    return [
      {
        ...created,
        id: prior.id,
        reactions: prior.reactions,
        comments: prior.comments,
        sample: prior.sample,
      },
    ];
  });
  return [...kept, ...next];
}
