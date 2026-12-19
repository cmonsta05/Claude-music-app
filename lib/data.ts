import { db, newId, now } from "./db";
import { getProvider, providers } from "./providers";
import type { ProviderProfile, TokenSet } from "./providers/types";
import type { PlaylistItem, PoolTrack } from "./matching";
import { profileFromListening, trackKey, type GenreProfile } from "./taste";
import { genresForArtists } from "./genres";

const SYNC_EVERY_MS = 15 * 60 * 1000;

// ---------- accounts ----------

export function upsertUserFromLogin(provider: string, p: ProviderProfile, t: TokenSet): string {
  const d = db();
  const existing = d
    .prepare("SELECT user_id FROM accounts WHERE provider = ? AND provider_user_id = ?")
    .get(provider, p.providerUserId) as { user_id: string } | undefined;
  if (existing) {
    d.prepare(
      `UPDATE accounts SET access_token = ?, refresh_token = COALESCE(?, refresh_token), expires_at = ?
       WHERE provider = ? AND provider_user_id = ?`,
    ).run(t.accessToken, t.refreshToken, t.expiresAt, provider, p.providerUserId);
    d.prepare("UPDATE users SET display_name = ?, image_url = ? WHERE id = ?").run(p.displayName, p.imageUrl, existing.user_id);
    return existing.user_id;
  }
  const id = newId();
  d.transaction(() => {
    d.prepare("INSERT INTO users (id, display_name, image_url, created_at) VALUES (?, ?, ?, ?)").run(id, p.displayName, p.imageUrl, now());
    d.prepare(
      `INSERT INTO accounts (provider, provider_user_id, user_id, access_token, refresh_token, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(provider, p.providerUserId, id, t.accessToken, t.refreshToken, t.expiresAt);
  })();
  return id;
}

/** The user's linked service and a fresh access token for it. */
export async function serviceFor(userId: string) {
  const a = db().prepare("SELECT * FROM accounts WHERE user_id = ? LIMIT 1").get(userId) as
    | { provider: string; provider_user_id: string; access_token: string; refresh_token: string | null; expires_at: number }
    | undefined;
  if (!a) throw new Error("No music service linked");
  const provider = getProvider(a.provider);
  if (!provider) throw new Error(`${a.provider} is not available`);
  let token = a.access_token;
  if (a.expires_at < now()) {
    const t = await provider.refresh({ accessToken: a.access_token, refreshToken: a.refresh_token, expiresAt: a.expires_at });
    db().prepare("UPDATE accounts SET access_token = ?, refresh_token = ?, expires_at = ? WHERE provider = ? AND provider_user_id = ?")
      .run(t.accessToken, t.refreshToken, t.expiresAt, a.provider, a.provider_user_id);
    token = t.accessToken;
  }
  return { provider, token };
}

// ---------- taste ----------

export function setPaused(userId: string, paused: boolean) {
  db().prepare("UPDATE users SET tracking_paused = ? WHERE id = ?").run(paused ? 1 : 0, userId);
}

/** Pulls recent listening and rebuilds the taste profile. Skipped while paused or if synced recently. */
export async function syncListening(userId: string, force = false, budgetMs = 20_000): Promise<boolean> {
  const u = db().prepare("SELECT tracking_paused, last_synced_at, genres_pending FROM users WHERE id = ?").get(userId) as
    | { tracking_paused: number; last_synced_at: number | null; genres_pending: number }
    | undefined;
  if (!u || u.tracking_paused) return false;
  if (!force && !u.genres_pending && u.last_synced_at && now() - u.last_synced_at < SYNC_EVERY_MS) return false;

  const { provider, token } = await serviceFor(userId);
  const snap = await provider.listening(token);

  // Fill in genres the service didn't provide, biggest artists first.
  const needGenres = [...snap.artists].filter((a) => !a.genres.length).sort((x, y) => y.weight - x.weight).map((a) => a.name);
  const { genres: looked, complete } = await genresForArtists(needGenres, budgetMs);
  for (const a of snap.artists) if (!a.genres.length) a.genres = looked.get(a.name) ?? [];
  const byName = new Map(snap.artists.map((a) => [a.name, a.genres]));
  for (const t of snap.tracks) {
    if (!t.genres.length) t.genres = [...new Set(t.artistNames.flatMap((n) => byName.get(n) ?? looked.get(n) ?? []))];
  }
  const profile = profileFromListening(snap);

  const d = db();
  d.transaction(() => {
    d.prepare("DELETE FROM user_genres WHERE user_id = ?").run(userId);
    const g = d.prepare("INSERT INTO user_genres (user_id, genre, weight) VALUES (?, ?, ?)");
    for (const [genre, w] of Object.entries(profile)) g.run(userId, genre, w);

    d.prepare("DELETE FROM user_tracks WHERE user_id = ?").run(userId);
    const t = d.prepare(
      `INSERT INTO user_tracks (user_id, track_key, provider, provider_track_id, isrc, title, artist, genres, weight)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, track_key) DO UPDATE SET weight = weight + excluded.weight`,
    );
    for (const tr of snap.tracks) {
      t.run(userId, trackKey(tr), provider.id, tr.providerTrackId, tr.isrc, tr.title, tr.artist, JSON.stringify(tr.genres), tr.weight);
    }
    // If some artists' genres are still being looked up, the next visit carries on right away.
    d.prepare("UPDATE users SET last_synced_at = ?, genres_pending = ? WHERE id = ?").run(now(), complete ? 0 : 1, userId);
  })();
  return true;
}

export function getProfile(userId: string): GenreProfile {
  const rows = db().prepare("SELECT genre, weight FROM user_genres WHERE user_id = ?").all(userId) as { genre: string; weight: number }[];
  return Object.fromEntries(rows.map((r) => [r.genre, r.weight]));
}

export function getPoolTracks(userId: string): PoolTrack[] {
  const rows = db().prepare("SELECT * FROM user_tracks WHERE user_id = ?").all(userId) as {
    track_key: string; provider: string; provider_track_id: string; isrc: string | null;
    title: string; artist: string; genres: string; weight: number;
  }[];
  return rows.map((r) => ({
    key: r.track_key,
    ownerId: userId,
    ref: { provider: r.provider, providerTrackId: r.provider_track_id, isrc: r.isrc, title: r.title, artist: r.artist },
    genres: JSON.parse(r.genres),
    weight: r.weight,
  }));
}

export function heardKeys(userId: string): Set<string> {
  const rows = db().prepare("SELECT track_key FROM user_tracks WHERE user_id = ?").all(userId) as { track_key: string }[];
  return new Set(rows.map((r) => r.track_key));
}

/** v1 matches among friends: everyone who shares at least one group with the user. */
export function friendIds(userId: string): string[] {
  const rows = db().prepare(
    `SELECT DISTINCT b.user_id FROM group_members a JOIN group_members b ON a.group_id = b.group_id
     WHERE a.user_id = ? AND b.user_id != ?`,
  ).all(userId, userId) as { user_id: string }[];
  return rows.map((r) => r.user_id);
}

// ---------- groups ----------

export interface Group { id: string; name: string; invite_code: string; owner_id: string }
export interface Member { id: string; display_name: string; image_url: string | null; provider: string }

export function createGroup(userId: string, name: string): string {
  const id = newId();
  const d = db();
  d.transaction(() => {
    d.prepare("INSERT INTO groups (id, name, invite_code, owner_id, created_at) VALUES (?, ?, ?, ?, ?)").run(id, name, newId(9), userId, now());
    d.prepare("INSERT INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)").run(id, userId, now());
  })();
  return id;
}

export function groupByInvite(code: string): Group | null {
  return (db().prepare("SELECT * FROM groups WHERE invite_code = ?").get(code) as Group | undefined) ?? null;
}

export function joinGroup(groupId: string, userId: string) {
  db().prepare("INSERT OR IGNORE INTO group_members (group_id, user_id, joined_at) VALUES (?, ?, ?)").run(groupId, userId, now());
}

export function leaveGroup(groupId: string, userId: string) {
  db().prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?").run(groupId, userId);
}

export function groupsFor(userId: string): (Group & { members: number })[] {
  return db().prepare(
    `SELECT g.*, (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) AS members
     FROM groups g JOIN group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY g.created_at DESC`,
  ).all(userId) as (Group & { members: number })[];
}

/** Returns the group only if the user is in it. */
export function groupForMember(groupId: string, userId: string): { group: Group; members: Member[] } | null {
  const d = db();
  const group = d.prepare(
    "SELECT g.* FROM groups g JOIN group_members m ON m.group_id = g.id WHERE g.id = ? AND m.user_id = ?",
  ).get(groupId, userId) as Group | undefined;
  if (!group) return null;
  const members = d.prepare(
    `SELECT u.id, u.display_name, u.image_url, (SELECT provider FROM accounts WHERE user_id = u.id LIMIT 1) AS provider
     FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY m.joined_at`,
  ).all(groupId) as Member[];
  return { group, members };
}

export function getMutes(groupId: string, muterId: string): { userId: string; genre: string }[] {
  return (db().prepare("SELECT muted_user_id, genre FROM group_mutes WHERE group_id = ? AND muter_id = ?").all(groupId, muterId) as
    { muted_user_id: string; genre: string }[]).map((r) => ({ userId: r.muted_user_id, genre: r.genre }));
}

export function setMute(groupId: string, muterId: string, mutedUserId: string, genre: string, muted: boolean) {
  if (muted) {
    db().prepare("INSERT OR IGNORE INTO group_mutes (group_id, muter_id, muted_user_id, genre) VALUES (?, ?, ?, ?)").run(groupId, muterId, mutedUserId, genre);
  } else {
    db().prepare("DELETE FROM group_mutes WHERE group_id = ? AND muter_id = ? AND muted_user_id = ? AND genre = ?").run(groupId, muterId, mutedUserId, genre);
  }
}

// ---------- saving ----------

/** Finds each song on the user's own service (it may have come from a friend on another) and saves the playlist. */
export async function savePlaylist(userId: string, name: string, description: string, items: PlaylistItem[]) {
  const { provider, token } = await serviceFor(userId);
  const ids: string[] = [];
  for (const item of items) {
    const id = await provider.resolve(token, item.ref);
    if (id) ids.push(id);
  }
  if (!ids.length) throw new Error("None of these songs could be found on your service");
  const url = await provider.createPlaylist(token, name, description, ids);
  return { url, saved: ids.length, skipped: items.length - ids.length };
}

export const providerNames = Object.fromEntries(Object.values(providers).map((p) => [p.id, p.name]));
