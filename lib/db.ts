import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

// One SQLite file holds everything. Swapping to Postgres later only touches this layer.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  image_url TEXT,
  tracking_paused INTEGER NOT NULL DEFAULT 0,
  last_synced_at INTEGER,
  created_at INTEGER NOT NULL
);

-- A user can link one account per music service (Spotify now; Apple Music, SoundCloud later).
CREATE TABLE IF NOT EXISTS accounts (
  provider TEXT NOT NULL,
  provider_user_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- Taste profile: weight per specific genre.
CREATE TABLE IF NOT EXISTS user_genres (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  genre TEXT NOT NULL,
  weight REAL NOT NULL,
  PRIMARY KEY (user_id, genre)
);

-- Songs we know a user listens to. track_key is service-neutral (ISRC or artist|title),
-- so a Spotify user's song can be matched for an Apple Music user later.
CREATE TABLE IF NOT EXISTS user_tracks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  track_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_track_id TEXT NOT NULL,
  isrc TEXT,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  genres TEXT NOT NULL,           -- JSON array
  weight REAL NOT NULL,
  PRIMARY KEY (user_id, track_key)
);

-- Top artists with weights, for the Live page.
CREATE TABLE IF NOT EXISTS user_artists (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  weight REAL NOT NULL,
  genres TEXT NOT NULL,           -- JSON array
  image_url TEXT,
  PRIMARY KEY (user_id, name)
);

CREATE TABLE IF NOT EXISTS user_recent (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  played_at INTEGER NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  image_url TEXT,
  PRIMARY KEY (user_id, played_at)
);

-- Playlists made in the app and saved to a music service.
CREATE TABLE IF NOT EXISTS saved_playlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,             -- 'solo' or 'group'
  group_id TEXT,
  genres TEXT NOT NULL,           -- JSON array
  track_count INTEGER NOT NULL,
  images TEXT NOT NULL,           -- JSON array of up to 4 cover images
  url TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- Direct friends (two rows per friendship, one each way).
CREATE TABLE IF NOT EXISTS friendships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_id)
);

-- One taste snapshot per user per week (weeks start Sunday), for the weekly recap.
CREATE TABLE IF NOT EXISTS taste_weeks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week TEXT NOT NULL,             -- YYYY-MM-DD of that week's Sunday
  profile TEXT NOT NULL,          -- JSON genre -> share of listening (0..1)
  PRIMARY KEY (user_id, week)
);

-- Cached genre tags per artist name (looked up from MusicBrainz).
CREATE TABLE IF NOT EXISTS artist_genres (
  name_key TEXT PRIMARY KEY,
  genres TEXT NOT NULL,           -- JSON array
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);

-- Personal mutes: only change the muter's own version of the group playlist.
-- genre = '' mutes the whole person; otherwise just that corner of their chart.
CREATE TABLE IF NOT EXISTS group_mutes (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  muter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  muted_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  genre TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (group_id, muter_id, muted_user_id, genre)
);
`;

declare global {
  // Reuse one connection across hot reloads in dev.
  var __musicDb: Database.Database | undefined;
}

function open(): Database.Database {
  const file = process.env.DATABASE_FILE ?? path.join(process.cwd(), "data", "app.db");
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  // Columns added after the first release (ALTER fails harmlessly if the column already exists).
  for (const sql of [
    "ALTER TABLE users ADD COLUMN genres_pending INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user_tracks ADD COLUMN image_url TEXT",
    "ALTER TABLE user_tracks ADD COLUMN artist_names TEXT",
    "ALTER TABLE users ADD COLUMN sync_version INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE user_tracks ADD COLUMN album_id TEXT",
    "ALTER TABLE users ADD COLUMN phone TEXT",
  ]) {
    try { db.exec(sql); } catch {}
  }
  return db;
}

export function db(): Database.Database {
  if (!globalThis.__musicDb) globalThis.__musicDb = open();
  return globalThis.__musicDb;
}

export const now = () => Date.now();

export function newId(bytes = 12): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("base64url");
}
