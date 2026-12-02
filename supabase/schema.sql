-- Splashcam beta schema.
-- The app currently syncs one JSON document when
-- EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set.
-- These tables are the relational shape to move to next.

create table if not exists app_documents (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists profiles (
  id uuid primary key,
  username text unique not null,
  display_name text not null,
  age_bracket text not null,
  skill_level text not null,
  region text not null default '',
  training_mode boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id uuid primary key,
  user_id uuid not null references profiles (id),
  mode text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_ms integer not null,
  makes integer not null,
  attempts integer not null,
  longest_streak integer not null,
  points integer not null default 0,
  video_uri text
);

create table if not exists shots (
  id uuid primary key,
  session_id uuid not null references sessions (id) on delete cascade,
  timestamp_ms integer not null,
  distance_zone text not null,
  distance_feet numeric not null,
  result text not null,
  arc_degrees numeric,
  release_consistency numeric,
  tags text[] not null default '{}',
  court_x numeric,
  court_y numeric,
  corrected boolean not null default false
);

create table if not exists clips (
  id uuid primary key,
  user_id uuid not null references profiles (id),
  session_id uuid not null references sessions (id) on delete cascade,
  shot_id uuid not null references shots (id) on delete cascade,
  title text not null,
  trick_score integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists reactions (
  id uuid primary key,
  clip_id uuid not null references clips (id) on delete cascade,
  user_id uuid not null references profiles (id),
  emoji text not null,
  created_at timestamptz not null default now()
);

create table if not exists comments (
  id uuid primary key,
  clip_id uuid not null references clips (id) on delete cascade,
  user_id uuid not null references profiles (id),
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists follows (
  follower_id uuid not null references profiles (id),
  followee_id uuid not null references profiles (id),
  primary key (follower_id, followee_id)
);

create table if not exists leagues (
  id uuid primary key,
  name text not null,
  kind text not null,
  sponsor_name text not null default '',
  sponsor_logo_url text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists league_members (
  league_id uuid not null references leagues (id) on delete cascade,
  user_id uuid not null references profiles (id),
  primary key (league_id, user_id)
);

create table if not exists bracket_slots (
  id text not null,
  league_id uuid not null references leagues (id) on delete cascade,
  round integer not null,
  index integer not null,
  player_a uuid,
  player_b uuid,
  winner_id uuid,
  primary key (league_id, id)
);

create table if not exists head_to_heads (
  id uuid primary key,
  challenger_id uuid not null references profiles (id),
  opponent_id uuid not null references profiles (id),
  status text not null,
  challenger_score integer,
  opponent_score integer,
  created_at timestamptz not null default now()
);

-- Training clips are files. Metadata can live here; bytes go in the
-- `training-clips` storage bucket.
create table if not exists training_recordings (
  id uuid primary key,
  user_id uuid references profiles (id),
  recorded_at timestamptz not null,
  device_model text not null,
  hoop_type text,
  lighting text,
  notes text,
  storage_path text
);

insert into storage.buckets (id, name, public)
values ('training-clips', 'training-clips', false)
on conflict (id) do nothing;
