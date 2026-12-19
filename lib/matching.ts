import type { TrackRef } from "./providers/types";
import { cosine, type GenreProfile } from "./taste";

export interface PoolTrack {
  key: string;
  ownerId: string;
  ref: TrackRef;
  genres: string[];
  weight: number;
}

export interface PlaylistItem {
  key: string;
  ref: TrackRef;
  genres: string[];
  score: number;
  /** Users whose listening put this song here. */
  from: string[];
  /** Which picked genre this song fills (playlist builder only). */
  forGenre?: string;
}

const MAX_PER_ARTIST = 2;
export const mainArtist = (t: TrackRef) => t.artist.split(",")[0].trim().toLowerCase();

/**
 * Keeps a playlist varied: at most 2 songs per artist and 1 per album.
 * "relaxed" allows a second song from an album, used only when there aren't enough songs otherwise.
 */
export class Variety {
  private artists = new Map<string, number>();
  private albums = new Map<string, number>();
  allows(t: TrackRef, relaxed = false): boolean {
    if ((this.artists.get(mainArtist(t)) ?? 0) >= MAX_PER_ARTIST) return false;
    return !t.albumId || (this.albums.get(t.albumId) ?? 0) < (relaxed ? 2 : 1);
  }
  add(t: TrackRef) {
    this.artists.set(mainArtist(t), (this.artists.get(mainArtist(t)) ?? 0) + 1);
    if (t.albumId) this.albums.set(t.albumId, (this.albums.get(t.albumId) ?? 0) + 1);
  }
}

/**
 * Reorders a playlist so genres are woven together and the same artist or album never plays twice in a row.
 * Takes one song at a time, preferring one whose genre differs from the last few songs.
 */
export function interleave(items: PlaylistItem[]): PlaylistItem[] {
  const genreOf = (i: PlaylistItem) => i.forGenre ?? i.genres[0] ?? "";
  // One queue per genre, each keeping its ranked order.
  const queues = new Map<string, PlaylistItem[]>();
  for (const i of items) queues.set(genreOf(i), [...(queues.get(genreOf(i)) ?? []), i]);
  const out: PlaylistItem[] = [];
  const recentGenres: string[] = [];
  while (out.length < items.length) {
    const last = out[out.length - 1];
    const options = [...queues.entries()].filter(([, q]) => q.length);
    // Prefer genres not heard recently, then the genre with the most songs left (keeps the blend even).
    options.sort(([ga, qa], [gb, qb]) =>
      (recentGenres.includes(ga) ? 1 : 0) - (recentGenres.includes(gb) ? 1 : 0) || qb.length - qa.length);
    let picked: PlaylistItem | undefined;
    for (const [, q] of options) {
      const idx = q.findIndex((c) => !last || (mainArtist(c.ref) !== mainArtist(last.ref) && (!c.ref.albumId || c.ref.albumId !== last.ref.albumId)));
      if (idx >= 0) { picked = q.splice(idx, 1)[0]; break; }
    }
    picked ??= options[0][1].shift()!;
    out.push(picked);
    recentGenres.push(genreOf(picked));
    if (recentGenres.length > Math.max(1, Math.floor(queues.size / 2))) recentGenres.shift();
  }
  return out;
}

/** "rock" matches "classic rock"; "classic rock" doesn't match "rock". */
export function genreMatches(trackGenres: string[], wanted: string): boolean {
  const w = wanted.toLowerCase();
  return trackGenres.some((g) => {
    const l = g.toLowerCase();
    return l === w || ` ${l} `.includes(` ${w} `);
  });
}

function merge(tracks: { t: PoolTrack; contribution: number }[]): Map<string, PlaylistItem> {
  const out = new Map<string, PlaylistItem>();
  for (const { t, contribution } of tracks) {
    const cur = out.get(t.key);
    if (cur) {
      cur.score += contribution;
      if (!cur.from.includes(t.ownerId)) cur.from.push(t.ownerId);
      cur.genres = [...new Set([...cur.genres, ...t.genres])];
    } else {
      out.set(t.key, { key: t.key, ref: t.ref, genres: [...t.genres], score: contribution, from: [t.ownerId] });
    }
  }
  return out;
}

/** Picks from a ranked list while keeping any one artist from taking over. */
function takeDiverse(ranked: PlaylistItem[], n: number, taken: Set<string>, variety: Variety) {
  const picked: PlaylistItem[] = [];
  for (const relaxed of [false, true]) {
    for (const item of ranked) {
      if (picked.length >= n) break;
      if (taken.has(item.key) || !variety.allows(item.ref, relaxed)) continue;
      picked.push(item);
      taken.add(item.key);
      variety.add(item.ref);
    }
  }
  return picked;
}

/**
 * Playlist builder: songs from people with similar taste, in the picked genre(s),
 * that the user hasn't listened to. One genre = all that genre; several = an even blend.
 */
export function buildPlaylist(opts: {
  myProfile: GenreProfile;
  heard: Set<string>;
  others: { userId: string; profile: GenreProfile; tracks: PoolTrack[] }[];
  genres: string[];
  size: number;
}): { items: PlaylistItem[]; missing: Record<string, number>; variety: Variety } {
  const { myProfile, heard, others, genres, size } = opts;
  const perGenre = Math.ceil(size / genres.length);
  const taken = new Set<string>(heard);
  const variety = new Variety();
  const buckets: PlaylistItem[][] = [];
  const missing: Record<string, number> = {};

  for (const g of genres) {
    const candidates = others.flatMap((o) => {
      // Everyone counts a little; people with similar taste count a lot more.
      const sim = 0.2 + cosine(myProfile, o.profile);
      return o.tracks.filter((t) => genreMatches(t.genres, g)).map((t) => ({ t, contribution: sim * t.weight }));
    });
    const ranked = [...merge(candidates).values()].sort((a, b) => b.score - a.score);
    const picked = takeDiverse(ranked, perGenre, taken, variety).map((i) => ({ ...i, forGenre: g }));
    buckets.push(picked);
    if (picked.length < perGenre) missing[g] = perGenre - picked.length;
  }

  // Weave genres together so a blend actually feels blended.
  return { items: interleave(buckets.flat()).slice(0, size), missing, variety };
}

/**
 * Group playlist: one shared pool from every member, re-ranked for the viewer.
 * Mutes only affect the viewer's own version.
 */
export function groupPlaylist(opts: {
  viewerProfile: GenreProfile;
  members: { userId: string; tracks: PoolTrack[] }[];
  mutes: { userId: string; genre: string }[]; // genre "" = whole person
  size: number;
}): PlaylistItem[] {
  const { viewerProfile, members, mutes, size } = opts;
  const fullyMuted = new Set(mutes.filter((m) => !m.genre).map((m) => m.userId));
  const mutedGenres = (uid: string) => mutes.filter((m) => m.userId === uid && m.genre).map((m) => m.genre);
  const active = members.filter((m) => !fullyMuted.has(m.userId));
  if (!active.length) return [];

  const vMax = Math.max(1e-9, ...Object.values(viewerProfile));
  const affinity = (genres: string[]) =>
    Math.min(1, genres.reduce((s, g) => s + (viewerProfile[g] ?? 0) / vMax, 0));

  const contributions = active.flatMap((m) => {
    const muted = mutedGenres(m.userId);
    const tracks = m.tracks.filter((t) => !muted.some((g) => genreMatches(t.genres, g)));
    // Normalize per member so heavy listeners don't drown out everyone else.
    const max = Math.max(1e-9, ...tracks.map((t) => t.weight));
    return tracks.map((t) => ({ t, contribution: t.weight / max }));
  });

  const pool = [...merge(contributions).values()];
  for (const item of pool) item.score *= 1 + affinity(item.genres);
  pool.sort((a, b) => b.score - a.score);

  // Fair start: every active member gets some of their songs in, then fill by score.
  const taken = new Set<string>();
  const variety = new Variety();
  const perMember = Math.max(1, Math.floor(size / (2 * active.length)));
  const items: PlaylistItem[] = [];
  for (const m of active) {
    items.push(...takeDiverse(pool.filter((i) => i.from.includes(m.userId)), perMember, taken, variety));
  }
  items.push(...takeDiverse(pool, size - items.length, taken, variety));
  return interleave(items.sort((a, b) => b.score - a.score).slice(0, size));
}

/**
 * Bridge playlist: starts fully in my taste and moves, song by song, into my friend's.
 * Song k aims for a mix that's k/(n-1) of the way to the friend.
 */
export function bridgePlaylist(opts: {
  me: { userId: string; profile: GenreProfile; tracks: PoolTrack[] };
  friend: { userId: string; profile: GenreProfile; tracks: PoolTrack[] };
  size: number;
}): PlaylistItem[] {
  const { me, friend, size } = opts;
  const norm = (p: GenreProfile) => {
    const max = Math.max(1e-9, ...Object.values(p));
    return (genres: string[]) => Math.min(1, genres.reduce((s, g) => s + (p[g] ?? 0) / max, 0));
  };
  const mine = norm(me.profile);
  const theirs = norm(friend.profile);
  const pool = [...merge([...me.tracks, ...friend.tracks].map((t) => ({ t, contribution: t.weight }))).values()];
  if (!pool.length) return [];
  const maxScore = Math.max(...pool.map((i) => i.score));

  // How far each song leans toward the friend: 0 = all me, 1 = all them.
  const lean = new Map(pool.map((item) => {
    const m = mine(item.genres), f = theirs(item.genres);
    return [item.key, m + f > 0 ? f / (m + f) : 0.5];
  }));
  const relevance = (item: PlaylistItem) => Math.max(mine(item.genres), theirs(item.genres)) + 0.2 * (item.score / maxScore);

  // For each step along the bridge, pick the song whose lean is closest to that step.
  const taken = new Set<string>();
  const variety = new Variety();
  const out: PlaylistItem[] = [];
  const n = Math.min(size, pool.length);
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0.5 : k / (n - 1);
    let best: PlaylistItem | null = null;
    let bestScore = -Infinity;
    for (const relaxed of [false, true]) {
      for (const item of pool) {
        if (taken.has(item.key) || !variety.allows(item.ref, relaxed)) continue;
        const s = -Math.abs(lean.get(item.key)! - t) * 2 + relevance(item) * 0.3;
        if (s > bestScore) { bestScore = s; best = item; }
      }
      if (best) break;
    }
    if (!best) break;
    taken.add(best.key);
    variety.add(best.ref);
    out.push(best);
  }
  // Order so the playlist moves steadily from my side to theirs.
  return out.sort((a, b) => lean.get(a.key)! - lean.get(b.key)!);
}
