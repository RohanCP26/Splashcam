import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { buildBracket, recordWinner } from '../domain/bracket';
import { createId, slugUsername } from '../domain/id';
import { createInitialDb } from '../domain/seed';
import { flipShotResult, setTrickDifficulty } from '../domain/shots';
import { syncSessionClips } from '../domain/highlights';
import type {
  HeadToHead,
  HeadToHeadSide,
  League,
  LeagueKind,
  Profile,
  ReactionEmoji,
  Session,
  SignInInput,
  SplashDb,
  TrainingLabels,
  TrainingRecording,
} from '../domain/types';
import { createLocalRepository, createMemoryRepository, createRepository, type SplashRepository } from '../services/repository';

interface AppApi {
  ready: boolean;
  syncWarning: string | null;
  db: SplashDb;
  profile: Profile | null;
  mySessions: Session[];
  signIn: (input: SignInInput) => string | null;
  signOut: () => void;
  updateProfile: (patch: Partial<Profile>) => string | null;
  setTrainingMode: (on: boolean) => void;
  saveSession: (session: Session) => void;
  flipShot: (sessionId: string, shotId: string) => void;
  setTrick: (sessionId: string, shotId: string, difficulty: number | null) => void;
  follow: (personId: string) => void;
  unfollow: (personId: string) => void;
  addFriend: (input: SignInInput) => string | null;
  react: (clipId: string, emoji: ReactionEmoji) => void;
  comment: (clipId: string, text: string) => void;
  addTraining: (recording: TrainingRecording) => void;
  updateTraining: (id: string, labels: TrainingLabels) => void;
  markTrainingUploaded: (ids: string[]) => void;
  createLeague: (input: {
    name: string;
    kind: LeagueKind;
    sponsorName: string;
    sponsorLogoUrl: string;
    memberIds: string[];
  }) => string | null;
  setBracketWinner: (leagueId: string, slotId: string, winnerId: string) => void;
  createHeadToHead: (opponentId: string) => HeadToHead | null;
  ensurePlayerTwo: () => string;
}

const AppContext = createContext<AppApi | null>(null);

const EMPTY: SplashDb = {
  version: 1,
  profile: null,
  profiles: [],
  people: [],
  sessions: [],
  clips: [],
  leagues: [],
  headToHeads: [],
  training: [],
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<SplashDb>(EMPTY);
  const [ready, setReady] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const repoRef = useRef<SplashRepository>(createMemoryRepository());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const preferred = createRepository();
      const loaded = await loadWithFallback(preferred, setSyncWarning);
      repoRef.current = loaded.repo;
      if (!cancelled) {
        setDb(loaded.db);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = (updater: (current: SplashDb) => SplashDb) => {
    setDb((current) => {
      const next = updater(current);
      void repoRef.current.save(next).catch(() => {
        setSyncWarning('Could not save. The latest change is still on this screen.');
      });
      return next;
    });
  };

  const mySessions = useMemo(
    () =>
      db.sessions
        .filter((session) => session.userId === db.profile?.id)
        .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)),
    [db.sessions, db.profile?.id],
  );

  const api: AppApi = {
    ready,
    syncWarning,
    db,
    profile: db.profile,
    mySessions,
    signIn(input) {
      const username = slugUsername(input.username);
      const displayName = input.displayName.trim();
      if (!displayName) return 'Add a name.';
      if (username.length < 2) return 'Usernames need at least 2 letters or numbers.';
      const taken = db.people.some((person) => person.username === username && !db.profiles.some((profile) => profile.id === person.id));
      if (taken) return 'That username is taken.';
      const existing = db.profiles.find((profile) => profile.username === username);
      const profile: Profile = existing
        ? {
            ...existing,
            displayName,
            ageBracket: input.ageBracket,
            skillLevel: input.skillLevel,
            region: input.region.trim() || existing.region,
          }
        : {
            id: createId('user'),
            displayName,
            username,
            ageBracket: input.ageBracket,
            skillLevel: input.skillLevel,
            region: input.region.trim() || 'Local',
            trainingMode: false,
            following: [],
            createdAt: new Date().toISOString(),
          };
      commit((current) => ({
        ...current,
        profile,
        profiles: upsert(current.profiles, profile),
        people: upsert(current.people, {
          id: profile.id,
          displayName: profile.displayName,
          username: profile.username,
          ageBracket: profile.ageBracket,
          skillLevel: profile.skillLevel,
          region: profile.region,
        }),
      }));
      return null;
    },
    signOut() {
      commit((current) => ({ ...current, profile: null }));
    },
    updateProfile(patch) {
      if (!db.profile) return 'Sign in first.';
      const username = patch.username ? slugUsername(patch.username) : db.profile.username;
      if (username.length < 2) return 'Usernames need at least 2 letters or numbers.';
      const clash = db.people.some((person) => person.username === username && person.id !== db.profile?.id);
      if (clash) return 'That username is taken.';
      const profile: Profile = {
        ...db.profile,
        ...patch,
        username,
        displayName: (patch.displayName ?? db.profile.displayName).trim() || db.profile.displayName,
        region: (patch.region ?? db.profile.region).trim() || 'Local',
      };
      commit((current) => writeProfile(current, profile));
      return null;
    },
    setTrainingMode(on) {
      if (!db.profile) return;
      commit((current) => writeProfile(current, { ...current.profile!, trainingMode: on }));
    },
    saveSession(session) {
      commit((current) => {
        const sessions = [session, ...current.sessions.filter((item) => item.id !== session.id)];
        return {
          ...current,
          sessions,
          clips: syncSessionClips(current.clips, session),
          headToHeads: refreshMatch(current.headToHeads, session),
        };
      });
    },
    flipShot(sessionId, shotId) {
      commit((current) => replaceSession(current, sessionId, (session) => flipShotResult(session, shotId)));
    },
    setTrick(sessionId, shotId, difficulty) {
      commit((current) => replaceSession(current, sessionId, (session) => setTrickDifficulty(session, shotId, difficulty)));
    },
    follow(personId) {
      if (!db.profile || personId === db.profile.id) return;
      if (db.profile.following.includes(personId)) return;
      commit((current) =>
        writeProfile(current, { ...current.profile!, following: [...current.profile!.following, personId] }),
      );
    },
    unfollow(personId) {
      if (!db.profile) return;
      commit((current) =>
        writeProfile(current, {
          ...current.profile!,
          following: current.profile!.following.filter((id) => id !== personId),
        }),
      );
    },
    addFriend(input) {
      const username = slugUsername(input.username);
      const displayName = input.displayName.trim();
      if (!displayName) return 'Add a name.';
      if (username.length < 2) return 'Usernames need at least 2 letters or numbers.';
      if (db.people.some((person) => person.username === username)) return 'That username is already here.';
      const person = {
        id: createId('person'),
        displayName,
        username,
        ageBracket: input.ageBracket,
        skillLevel: input.skillLevel,
        region: input.region.trim() || 'Local',
      };
      commit((current) => ({
        ...current,
        people: [...current.people, person],
        profile: current.profile
          ? { ...current.profile, following: [...current.profile.following, person.id] }
          : current.profile,
        profiles: current.profile
          ? upsert(current.profiles, { ...current.profile, following: [...current.profile.following, person.id] })
          : current.profiles,
      }));
      return null;
    },
    react(clipId, emoji) {
      if (!db.profile) return;
      const userId = db.profile.id;
      commit((current) => ({
        ...current,
        clips: current.clips.map((clip) => {
          if (clip.id !== clipId) return clip;
          const existing = clip.reactions.find((reaction) => reaction.userId === userId && reaction.emoji === emoji);
          const reactions = existing
            ? clip.reactions.filter((reaction) => reaction.id !== existing.id)
            : [...clip.reactions, { id: createId('react'), userId, emoji, createdAt: new Date().toISOString() }];
          return { ...clip, reactions };
        }),
      }));
    },
    comment(clipId, text) {
      if (!db.profile) return;
      const body = text.trim().slice(0, 200);
      if (!body) return;
      const userId = db.profile.id;
      commit((current) => ({
        ...current,
        clips: current.clips.map((clip) =>
          clip.id === clipId
            ? {
                ...clip,
                comments: [...clip.comments, { id: createId('comment'), userId, text: body, createdAt: new Date().toISOString() }],
              }
            : clip,
        ),
      }));
    },
    addTraining(recording) {
      commit((current) => ({ ...current, training: [recording, ...current.training] }));
    },
    updateTraining(id, labels) {
      commit((current) => ({
        ...current,
        training: current.training.map((recording) => (recording.id === id ? { ...recording, labels } : recording)),
      }));
    },
    markTrainingUploaded(ids) {
      const uploadedAt = new Date().toISOString();
      commit((current) => ({
        ...current,
        training: current.training.map((recording) => (ids.includes(recording.id) ? { ...recording, uploadedAt } : recording)),
      }));
    },
    createLeague(input) {
      if (!db.profile) return 'Sign in first.';
      const name = input.name.trim();
      if (!name) return 'Name the league.';
      const memberIds = Array.from(new Set([db.profile.id, ...input.memberIds])).slice(0, 8);
      const league: League = {
        id: createId('league'),
        name,
        kind: input.kind,
        sponsorName: input.sponsorName.trim(),
        sponsorLogoUrl: input.sponsorLogoUrl.trim(),
        memberIds,
        slots: buildBracket(memberIds),
        createdAt: new Date().toISOString(),
      };
      commit((current) => ({ ...current, leagues: [league, ...current.leagues] }));
      return null;
    },
    setBracketWinner(leagueId, slotId, winnerId) {
      commit((current) => ({
        ...current,
        leagues: current.leagues.map((league) =>
          league.id === leagueId ? { ...league, slots: recordWinner(league.slots, slotId, winnerId) } : league,
        ),
      }));
    },
    createHeadToHead(opponentId) {
      if (!db.profile || opponentId === db.profile.id) return null;
      const match: HeadToHead = {
        id: createId('h2h'),
        challengerId: db.profile.id,
        opponentId,
        mode: 'timed',
        status: 'awaiting_challenger',
        createdAt: new Date().toISOString(),
        realtime: 'unsupported',
      };
      commit((current) => ({ ...current, headToHeads: [match, ...current.headToHeads] }));
      return match;
    },
    ensurePlayerTwo() {
      const existing = db.people.find((person) => person.username === 'player2');
      if (existing) return existing.id;
      const id = createId('person');
      commit((current) => ({
        ...current,
        people: [
          ...current.people,
          {
            id,
            displayName: 'Player 2',
            username: 'player2',
            ageBracket: db.profile?.ageBracket ?? '18_24',
            skillLevel: db.profile?.skillLevel ?? 'intermediate',
            region: db.profile?.region ?? 'Local',
          },
        ],
      }));
      return id;
    },
  };

  return <AppContext.Provider value={api}>{children}</AppContext.Provider>;
}

export function useApp(): AppApi {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

async function loadWithFallback(
  preferred: SplashRepository,
  setWarning: (value: string | null) => void,
): Promise<{ repo: SplashRepository; db: SplashDb }> {
  try {
    const existing = await preferred.load();
    const db = existing ?? createInitialDb(Date.now());
    if (!existing) await preferred.save(db);
    return { repo: preferred, db };
  } catch {
    setWarning('Cloud sync is unavailable. Splashcam is storing data on this device.');
  }
  try {
    const local = createLocalRepository();
    const existing = await local.load();
    const db = existing ?? createInitialDb(Date.now());
    if (!existing) await local.save(db);
    return { repo: local, db };
  } catch {
    const memory = createMemoryRepository();
    const db = createInitialDb(Date.now());
    await memory.save(db);
    return { repo: memory, db };
  }
}

function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  const index = items.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [...items, item];
  return items.map((entry) => (entry.id === item.id ? item : entry));
}

function writeProfile(db: SplashDb, profile: Profile): SplashDb {
  return {
    ...db,
    profile,
    profiles: upsert(db.profiles, profile),
    people: upsert(db.people, {
      id: profile.id,
      displayName: profile.displayName,
      username: profile.username,
      ageBracket: profile.ageBracket,
      skillLevel: profile.skillLevel,
      region: profile.region,
    }),
  };
}

function replaceSession(db: SplashDb, sessionId: string, update: (session: Session) => Session): SplashDb {
  const current = db.sessions.find((session) => session.id === sessionId);
  if (!current) return db;
  const session = update(current);
  return {
    ...db,
    sessions: db.sessions.map((item) => (item.id === sessionId ? session : item)),
    clips: syncSessionClips(db.clips, session),
    headToHeads: refreshMatch(db.headToHeads, session),
  };
}

function refreshMatch(matches: HeadToHead[], session: Session): HeadToHead[] {
  if (!session.headToHeadId || !session.headToHeadSide) return matches;
  const side: HeadToHeadSide = session.headToHeadSide;
  return matches.map((match) => {
    if (match.id !== session.headToHeadId) return match;
    const next =
      side === 'challenger'
        ? { ...match, challengerScore: session.makes, challengerSessionId: session.id }
        : { ...match, opponentScore: session.makes, opponentSessionId: session.id };
    const challengerReady = next.challengerScore !== undefined;
    const opponentReady = next.opponentScore !== undefined;
    if (challengerReady && opponentReady) return { ...next, status: 'complete' };
    if (side === 'challenger') return { ...next, status: 'awaiting_opponent' };
    return { ...next, status: 'awaiting_challenger' };
  });
}
