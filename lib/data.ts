import { db, newId, now } from "./db";
import { getProvider, providers } from "./providers";
import type { ProviderProfile, TokenSet } from "./providers/types";
import type { PlaylistItem, PoolTrack } from "./matching";
import { profileFromListening, tasteMatch, trackKey, type GenreProfile } from "./taste";
import { cachedGenres, lookupInBackground, lookupRunning } from "./genres";

const SYNC_EVERY_MS = 15 * 60 * 1000;
/** Bump when sync starts storing new data, so everyone re-syncs once instead of waiting 15 minutes. */
const SYNC_VERSION = 3;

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
export async function syncListening(userId: string, force = false): Promise<boolean> {
  const u = db().prepare("SELECT tracking_paused, last_synced_at, sync_version FROM users WHERE id = ?").get(userId) as
    | { tracking_paused: number; last_synced_at: number | null; sync_version: number }
    | undefined;
  if (!u || u.tracking_paused) return false;
  const outdated = u.sync_version < SYNC_VERSION;
  if (!force && !outdated && u.last_synced_at && now() - u.last_synced_at < SYNC_EVERY_MS) return false;

  const { provider, token } = await serviceFor(userId);
  const snap = await provider.listening(token);

  const d = db();
  d.transaction(() => {
    d.prepare("DELETE FROM user_tracks WHERE user_id = ?").run(userId);
    const t = d.prepare(
      `INSERT INTO user_tracks (user_id, track_key, provider, provider_track_id, isrc, title, artist, artist_names, genres, weight, image_url, album_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, track_key) DO UPDATE SET weight = weight + excluded.weight`,
    );
    for (const tr of snap.tracks) {
      t.run(userId, trackKey(tr), provider.id, tr.providerTrackId, tr.isrc, tr.title, tr.artist,
        JSON.stringify(tr.artistNames), JSON.stringify(tr.genres), tr.weight, tr.imageUrl, tr.albumId);
    }

    d.prepare("DELETE FROM user_artists WHERE user_id = ?").run(userId);
    const a = d.prepare(
      `INSERT INTO user_artists (user_id, name, weight, genres, image_url) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, name) DO UPDATE SET weight = weight + excluded.weight`,
    );
    for (const ar of snap.artists) a.run(userId, ar.name, ar.weight, JSON.stringify(ar.genres), ar.imageUrl);

    d.prepare("DELETE FROM user_recent WHERE user_id = ?").run(userId);
    const r = d.prepare("INSERT OR IGNORE INTO user_recent (user_id, played_at, title, artist, image_url) VALUES (?, ?, ?, ?, ?)");
    for (const p of snap.recent) r.run(userId, p.playedAt, p.title, p.artist, p.imageUrl);
    d.prepare("UPDATE users SET last_synced_at = ?, sync_version = ? WHERE id = ?").run(now(), SYNC_VERSION, userId);
  })();

  startGenreLookups(userId);
  return true;
}

/**
 * Uses genres we already know right away and looks up the rest in the background (biggest artists first).
 * Safe to call again, e.g. if the app restarted mid-lookup. Returns true while lookups are running.
 */
export function startGenreLookups(userId: string): boolean {
  const d = db();
  if (lookupRunning(userId)) return true;
  const missing = applyGenres(userId);
  d.prepare("UPDATE users SET genres_pending = ? WHERE id = ?").run(missing.length ? 1 : 0, userId);
  if (!missing.length) return false;
  lookupInBackground(userId, missing, (done, ok) => {
    applyGenres(userId);
    // If the lookup site was unreachable, stay pending so the next page load tries again.
    if (done && ok) d.prepare("UPDATE users SET genres_pending = 0 WHERE id = ?").run(userId);
  });
  return true;
}

/**
 * Fills in artist and song genres from the cache and rebuilds the taste profile.
 * Returns the artists still missing genres, most-listened first.
 */
export function applyGenres(userId: string): string[] {
  const d = db();
  const artists = (d.prepare("SELECT name, weight, genres FROM user_artists WHERE user_id = ? ORDER BY weight DESC").all(userId) as
    { name: string; weight: number; genres: string }[]).map((a) => ({ ...a, genres: JSON.parse(a.genres) as string[] }));
  const { found, missing } = cachedGenres(artists.filter((a) => !a.genres.length).map((a) => a.name));
  for (const a of artists) if (!a.genres.length) a.genres = found.get(a.name) ?? [];
  const byName = new Map(artists.map((a) => [a.name, a.genres]));
  const profile = profileFromListening({ artists: artists.map((a) => ({ ...a, imageUrl: null })), tracks: [], recent: [] });

  const tracks = d.prepare("SELECT track_key, artist_names FROM user_tracks WHERE user_id = ?").all(userId) as
    { track_key: string; artist_names: string | null }[];
  d.transaction(() => {
    const ua = d.prepare("UPDATE user_artists SET genres = ? WHERE user_id = ? AND name = ?");
    for (const a of artists) ua.run(JSON.stringify(a.genres), userId, a.name);
    const ut = d.prepare("UPDATE user_tracks SET genres = ? WHERE user_id = ? AND track_key = ?");
    for (const t of tracks) {
      const names: string[] = t.artist_names ? JSON.parse(t.artist_names) : [];
      ut.run(JSON.stringify([...new Set(names.flatMap((n) => byName.get(n) ?? []))]), userId, t.track_key);
    }
    d.prepare("DELETE FROM user_genres WHERE user_id = ?").run(userId);
    const g = d.prepare("INSERT INTO user_genres (user_id, genre, weight) VALUES (?, ?, ?)");
    for (const [genre, w] of Object.entries(profile)) g.run(userId, genre, w);
    saveWeek(userId, profile);
  })();
  return missing;
}

export function getProfile(userId: string): GenreProfile {
  const rows = db().prepare("SELECT genre, weight FROM user_genres WHERE user_id = ?").all(userId) as { genre: string; weight: number }[];
  return Object.fromEntries(rows.map((r) => [r.genre, r.weight]));
}

export function getPoolTracks(userId: string): PoolTrack[] {
  const rows = db().prepare("SELECT * FROM user_tracks WHERE user_id = ?").all(userId) as {
    track_key: string; provider: string; provider_track_id: string; isrc: string | null;
    title: string; artist: string; genres: string; weight: number; image_url: string | null; album_id: string | null;
  }[];
  return rows.map((r) => ({
    key: r.track_key,
    ownerId: userId,
    ref: { provider: r.provider, providerTrackId: r.provider_track_id, isrc: r.isrc, title: r.title, artist: r.artist, imageUrl: r.image_url, albumId: r.album_id },
    genres: JSON.parse(r.genres),
    weight: r.weight,
  }));
}

export function heardKeys(userId: string): Set<string> {
  const rows = db().prepare("SELECT track_key FROM user_tracks WHERE user_id = ?").all(userId) as { track_key: string }[];
  return new Set(rows.map((r) => r.track_key));
}

/** Friends: people added directly, plus everyone who shares a group with the user. */
export function friendIds(userId: string): string[] {
  const rows = db().prepare(
    `SELECT b.user_id AS id FROM group_members a JOIN group_members b ON a.group_id = b.group_id
     WHERE a.user_id = ? AND b.user_id != ?
     UNION SELECT friend_id AS id FROM friendships WHERE user_id = ?`,
  ).all(userId, userId, userId) as { id: string }[];
  return rows.map((r) => r.id);
}

export function addFriend(userId: string, friendId: string) {
  const d = db();
  const ins = d.prepare("INSERT OR IGNORE INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)");
  d.transaction(() => { ins.run(userId, friendId, now()); ins.run(friendId, userId, now()); })();
}

export function removeFriend(userId: string, friendId: string) {
  db().prepare("DELETE FROM friendships WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)").run(userId, friendId, friendId, userId);
}

/** Keeps the last 10 digits so "+1 (937) 555-0100" and "9375550100" match. */
export const normalizePhone = (raw: string) => raw.replace(/\D/g, "").slice(-10);

export function setPhone(userId: string, raw: string) {
  const p = normalizePhone(raw);
  db().prepare("UPDATE users SET phone = ? WHERE id = ?").run(p.length >= 7 ? p : null, userId);
}

export interface PersonCard {
  id: string; name: string; imageUrl: string | null; service: string; match: number; isFriend: boolean;
}

function personCards(viewerId: string, rows: { id: string; display_name: string; image_url: string | null; provider: string | null }[]): PersonCard[] {
  const mine = getProfile(viewerId);
  const friends = new Set(friendIds(viewerId));
  return rows.map((r) => ({
    id: r.id, name: r.display_name, imageUrl: r.image_url, service: providerNames[r.provider ?? ""] ?? r.provider ?? "Unknown",
    match: tasteMatch(mine, getProfile(r.id)), isFriend: friends.has(r.id),
  }));
}

const PERSON_SQL = `SELECT u.id, u.display_name, u.image_url, (SELECT provider FROM accounts WHERE user_id = u.id LIMIT 1) AS provider FROM users u`;

/**
 * Finds people on the app by name, or by exact phone number (only an exact number match is shown,
 * so numbers can't be fished for). Each result says which music service they use.
 */
export function searchPeople(viewerId: string, q: string): PersonCard[] {
  const digits = normalizePhone(q);
  const rows = digits.length >= 7
    ? db().prepare(`${PERSON_SQL} WHERE u.phone = ? AND u.id != ?`).all(digits, viewerId)
    : q.trim().length >= 2
      ? db().prepare(`${PERSON_SQL} WHERE u.display_name LIKE ? AND u.id != ? LIMIT 20`).all(`%${q.trim()}%`, viewerId)
      : [];
  return personCards(viewerId, rows as never);
}

export function friendCards(viewerId: string): PersonCard[] {
  const ids = friendIds(viewerId);
  if (!ids.length) return [];
  const rows = db().prepare(`${PERSON_SQL} WHERE u.id IN (${ids.map(() => "?").join(",")})`).all(...ids);
  return personCards(viewerId, rows as never).sort((a, b) => b.match - a.match);
}

// ---------- weekly recap ----------

const weekOf = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay()); // back to Sunday
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const shares = (p: GenreProfile) => {
  const total = Object.values(p).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries(p).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([g, w]) => [g, w / total]));
};

function saveWeek(userId: string, profile: GenreProfile) {
  if (!Object.keys(profile).length) return;
  db().prepare(
    `INSERT INTO taste_weeks (user_id, week, profile) VALUES (?, ?, ?)
     ON CONFLICT (user_id, week) DO UPDATE SET profile = excluded.profile`,
  ).run(userId, weekOf(now()), JSON.stringify(shares(profile)));
}

/** Change in each genre's share of listening since the most recent earlier week, in percentage points. */
export function weeklyChange(userId: string): { since: string; change: Record<string, number> } | null {
  const prev = db().prepare("SELECT week, profile FROM taste_weeks WHERE user_id = ? AND week < ? ORDER BY week DESC LIMIT 1")
    .get(userId, weekOf(now())) as { week: string; profile: string } | undefined;
  if (!prev) return null;
  const before: Record<string, number> = JSON.parse(prev.profile);
  const nowShares = shares(getProfile(userId));
  const change: Record<string, number> = {};
  for (const g of new Set([...Object.keys(before), ...Object.keys(nowShares)])) {
    change[g] = Math.round(((nowShares[g] ?? 0) - (before[g] ?? 0)) * 100);
  }
  return { since: prev.week, change };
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
export async function savePlaylist(
  userId: string,
  name: string,
  description: string,
  items: PlaylistItem[],
  meta: { kind: "solo" | "group" | "bridge"; groupId?: string; genres: string[] },
) {
  const { provider, token } = await serviceFor(userId);
  const ids: string[] = [];
  for (const item of items) {
    const id = await provider.resolve(token, item.ref);
    if (id) ids.push(id);
  }
  if (!ids.length) throw new Error("None of these songs could be found on your service");
  const url = await provider.createPlaylist(token, name, description, ids);
  const images = [...new Set(items.map((i) => i.ref.imageUrl).filter(Boolean))].slice(0, 4);
  db().prepare(
    `INSERT INTO saved_playlists (id, user_id, name, kind, group_id, genres, track_count, images, url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(newId(), userId, name, meta.kind, meta.groupId ?? null, JSON.stringify(meta.genres.slice(0, 8)), ids.length, JSON.stringify(images), url, now());
  return { url, saved: ids.length, skipped: items.length - ids.length };
}

// ---------- live page + library ----------

export interface ArtistStat { name: string; weight: number; genres: string[]; imageUrl: string | null }
export function topArtists(userId: string, n = 10): ArtistStat[] {
  return (db().prepare("SELECT name, weight, genres, image_url FROM user_artists WHERE user_id = ? ORDER BY weight DESC LIMIT ?").all(userId, n) as
    { name: string; weight: number; genres: string; image_url: string | null }[]).map((r) => ({
    name: r.name, weight: r.weight, genres: JSON.parse(r.genres), imageUrl: r.image_url,
  }));
}

export interface RecentPlay { title: string; artist: string; imageUrl: string | null; playedAt: number }
export function recentPlays(userId: string, n = 12): RecentPlay[] {
  return (db().prepare("SELECT title, artist, image_url, played_at FROM user_recent WHERE user_id = ? ORDER BY played_at DESC LIMIT ?").all(userId, n) as
    { title: string; artist: string; image_url: string | null; played_at: number }[]).map((r) => ({
    title: r.title, artist: r.artist, imageUrl: r.image_url, playedAt: r.played_at,
  }));
}

export function listeningStats(userId: string) {
  const d = db();
  const one = (sql: string) => (d.prepare(sql).get(userId) as { n: number }).n;
  return {
    songs: one("SELECT COUNT(*) AS n FROM user_tracks WHERE user_id = ?"),
    artists: one("SELECT COUNT(*) AS n FROM user_artists WHERE user_id = ?"),
    genres: one("SELECT COUNT(*) AS n FROM user_genres WHERE user_id = ?"),
    playlists: one("SELECT COUNT(*) AS n FROM saved_playlists WHERE user_id = ?"),
    artistsMapped: one("SELECT COUNT(*) AS n FROM user_artists WHERE user_id = ? AND genres != '[]'"),
  };
}

export interface SavedPlaylist {
  id: string; name: string; kind: "solo" | "group" | "bridge"; groupId: string | null; groupName: string | null;
  genres: string[]; trackCount: number; images: string[]; url: string; createdAt: number;
}
export function savedPlaylists(userId: string): SavedPlaylist[] {
  return (db().prepare(
    `SELECT p.*, g.name AS group_name FROM saved_playlists p LEFT JOIN groups g ON g.id = p.group_id
     WHERE p.user_id = ? ORDER BY p.created_at DESC`,
  ).all(userId) as Record<string, unknown>[]).map((r) => ({
    id: r.id as string, name: r.name as string, kind: r.kind as "solo" | "group" | "bridge", groupId: (r.group_id as string) ?? null,
    groupName: (r.group_name as string) ?? null, genres: JSON.parse(r.genres as string), trackCount: r.track_count as number,
    images: JSON.parse(r.images as string), url: r.url as string, createdAt: r.created_at as number,
  }));
}

export function deleteSavedPlaylist(userId: string, id: string) {
  db().prepare("DELETE FROM saved_playlists WHERE id = ? AND user_id = ?").run(id, userId);
}

export const providerNames = Object.fromEntries(Object.values(providers).map((p) => [p.id, p.name]));
