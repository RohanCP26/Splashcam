import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SplashDb } from '../domain/types';

const STORAGE_KEY = 'splashcam.db.v1';

export interface SplashRepository {
  load(): Promise<SplashDb | null>;
  save(db: SplashDb): Promise<void>;
}

export function createRepository(): SplashRepository {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) return createSupabaseRepository(url, key);
  return createLocalRepository();
}

export function createLocalRepository(): SplashRepository {
  return {
    async load() {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SplashDb;
      if (parsed.version !== 1) return null;
      return parsed;
    },
    async save(db) {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    },
  };
}

export function createMemoryRepository(): SplashRepository {
  let current: SplashDb | null = null;
  return {
    async load() {
      return current;
    },
    async save(db) {
      current = db;
    },
  };
}

/**
 * Beta sync stores the whole local document in one Supabase row.
 * The SQL file also describes the relational tables this should grow into.
 */
export function createSupabaseRepository(url: string, key: string): SplashRepository {
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
  };
  return {
    async load() {
      const response = await fetch(`${url}/rest/v1/app_documents?id=eq.default&select=payload`, { headers });
      if (!response.ok) throw new Error(`Supabase load failed (${response.status})`);
      const rows = (await response.json()) as { payload?: SplashDb }[];
      const payload = rows[0]?.payload;
      if (!payload || payload.version !== 1) return null;
      return payload;
    },
    async save(db) {
      const response = await fetch(`${url}/rest/v1/app_documents`, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({ id: 'default', payload: db }),
      });
      if (!response.ok) throw new Error(`Supabase save failed (${response.status})`);
    },
  };
}
