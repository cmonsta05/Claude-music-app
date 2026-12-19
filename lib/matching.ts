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
const mainArtist = (t: TrackRef) => t.artist.split(",")[0].trim().toLowerCase();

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
function takeDiverse(ranked: PlaylistItem[], n: number, taken: Set<string>, artistCount: Map<string, number>) {
  const picked: PlaylistItem[] = [];
  for (const item of ranked) {
    if (picked.length >= n) break;
    if (taken.has(item.key)) continue;
    const a = mainArtist(item.ref);
    if ((artistCount.get(a) ?? 0) >= MAX_PER_ARTIST) continue;
    picked.push(item);
    taken.add(item.key);
    artistCount.set(a, (artistCount.get(a) ?? 0) + 1);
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
}): { items: PlaylistItem[]; missing: Record<string, number> } {
  const { myProfile, heard, others, genres, size } = opts;
  const perGenre = Math.ceil(size / genres.length);
  const taken = new Set<string>(heard);
  const artistCount = new Map<string, number>();
  const buckets: PlaylistItem[][] = [];
  const missing: Record<string, number> = {};

  for (const g of genres) {
    const candidates = others.flatMap((o) => {
      // Everyone counts a little; people with similar taste count a lot more.
      const sim = 0.2 + cosine(myProfile, o.profile);
      return o.tracks.filter((t) => genreMatches(t.genres, g)).map((t) => ({ t, contribution: sim * t.weight }));
    });
    const ranked = [...merge(candidates).values()].sort((a, b) => b.score - a.score);
    const picked = takeDiverse(ranked, perGenre, taken, artistCount).map((i) => ({ ...i, forGenre: g }));
    buckets.push(picked);
    if (picked.length < perGenre) missing[g] = perGenre - picked.length;
  }

  // Interleave genres so a blend actually feels blended.
  const items: PlaylistItem[] = [];
  for (let i = 0; items.length < size && buckets.some((b) => b[i]); i++) {
    for (const b of buckets) if (b[i] && items.length < size) items.push(b[i]);
  }
  return { items, missing };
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
  const artistCount = new Map<string, number>();
  const perMember = Math.max(1, Math.floor(size / (2 * active.length)));
  const items: PlaylistItem[] = [];
  for (const m of active) {
    items.push(...takeDiverse(pool.filter((i) => i.from.includes(m.userId)), perMember, taken, artistCount));
  }
  items.push(...takeDiverse(pool, size - items.length, taken, artistCount));
  return items.sort((a, b) => b.score - a.score).slice(0, size);
}
