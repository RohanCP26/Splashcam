export type AgeBracket = 'under_13' | '13_17' | '18_24' | '25_34' | '35_plus';

export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'elite';

export type DistanceZone = 'paint' | 'short' | 'mid' | 'three' | 'deep';

export type ShotResult = 'make' | 'miss';

export type ShotTag = 'swish' | 'long_range' | 'buzzer_beater' | 'bank' | 'trick';

export type GameMode =
  | 'free_shoot'
  | 'around_the_world'
  | 'horse'
  | 'timed'
  | 'three_point'
  | 'head_to_head';

export type ReactionEmoji = 'fire' | 'splash' | 'clap';

export type LeagueKind = 'office' | 'school' | 'open';

export type HeadToHeadSide = 'challenger' | 'opponent';

export interface Profile {
  id: string;
  displayName: string;
  username: string;
  ageBracket: AgeBracket;
  skillLevel: SkillLevel;
  region: string;
  trainingMode: boolean;
  following: string[];
  createdAt: string;
}

export interface Person {
  id: string;
  displayName: string;
  username: string;
  ageBracket: AgeBracket;
  skillLevel: SkillLevel;
  region: string;
  sample?: boolean;
}

export interface DetectorMarks {
  swish: boolean;
  bank: boolean;
  trick: boolean;
}

export interface VideoSpan {
  uri: string | null;
  startMs: number;
  endMs: number;
}

export interface SlowMoSpan {
  startMs: number;
  endMs: number;
  playbackRate: number;
}

export interface Shot {
  id: string;
  sessionId: string;
  index: number;
  timestampMs: number;
  recordedAt: string;
  distanceZone: DistanceZone;
  distanceFeet: number;
  result: ShotResult;
  arcDegrees: number;
  releaseConsistency: number;
  tags: ShotTag[];
  marks: DetectorMarks;
  buzzerEligible: boolean;
  pointsAwarded: number;
  trickDifficulty?: number;
  courtX: number;
  courtY: number;
  videoSegment: VideoSpan;
  slowMo: SlowMoSpan;
  corrected: boolean;
}

export interface Session {
  id: string;
  userId: string;
  mode: GameMode;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  shots: Shot[];
  makes: number;
  attempts: number;
  longestStreak: number;
  points: number;
  letters: number;
  completed: boolean;
  videoUri: string | null;
  headToHeadId?: string;
  headToHeadSide?: HeadToHeadSide;
}

export interface Reaction {
  id: string;
  userId: string;
  emoji: ReactionEmoji;
  createdAt: string;
}

export interface Comment {
  id: string;
  userId: string;
  text: string;
  createdAt: string;
}

export interface Clip {
  id: string;
  userId: string;
  sessionId: string;
  shotId: string;
  title: string;
  createdAt: string;
  tags: ShotTag[];
  distanceFeet: number;
  distanceZone: DistanceZone;
  arcDegrees: number;
  mode: GameMode;
  reactions: Reaction[];
  comments: Comment[];
  trickDifficulty?: number;
  trickScore: number;
  slowMo: SlowMoSpan;
  videoUri: string | null;
  videoSegment: VideoSpan;
  sample?: boolean;
}

export interface TrainingLabels {
  hoopType?: string;
  lighting?: string;
  notes?: string;
}

export interface TrainingRecording {
  id: string;
  uri: string | null;
  filename: string;
  timestamp: string;
  deviceModel: string;
  durationMs: number;
  labels: TrainingLabels;
  uploadedAt?: string;
}

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  kind: 'daily';
  metric: 'deep_streak' | 'makes' | 'attempts' | 'swish';
  target: number;
}

export interface SeasonalEvent {
  id: string;
  name: string;
  description: string;
  sponsorName: string;
  sponsorLogoUrl: string;
  status: 'upcoming';
}

export interface BracketSlot {
  id: string;
  round: number;
  index: number;
  playerA?: string;
  playerB?: string;
  scoreA?: number;
  scoreB?: number;
  winnerId?: string;
}

export interface League {
  id: string;
  name: string;
  kind: LeagueKind;
  sponsorName: string;
  sponsorLogoUrl: string;
  memberIds: string[];
  slots: BracketSlot[];
  createdAt: string;
}

export interface HeadToHead {
  id: string;
  challengerId: string;
  opponentId: string;
  mode: 'timed';
  status: 'awaiting_challenger' | 'awaiting_opponent' | 'complete';
  challengerSessionId?: string;
  opponentSessionId?: string;
  challengerScore?: number;
  opponentScore?: number;
  createdAt: string;
  /** Live sync is not connected in this beta. */
  realtime: 'unsupported';
}

export interface SplashDb {
  version: 1;
  profile: Profile | null;
  profiles: Profile[];
  people: Person[];
  sessions: Session[];
  clips: Clip[];
  leagues: League[];
  headToHeads: HeadToHead[];
  training: TrainingRecording[];
}

export interface SignInInput {
  displayName: string;
  username: string;
  ageBracket: AgeBracket;
  skillLevel: SkillLevel;
  region: string;
}
