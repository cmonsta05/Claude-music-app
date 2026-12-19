import { buildPlaylist, groupPlaylist, interleave, type PlaylistItem } from "./matching";
import { friendIds, getMutes, getPoolTracks, getProfile, groupForMember, heardKeys, serviceFor } from "./data";
import { trackKey } from "./taste";

export const MAX_SIZE = 100;
export const clampSize = (n: unknown) => Math.min(MAX_SIZE, Math.max(5, Math.round(Number(n) || 30)));

/** Genres the builder can offer: the user's own plus anything in friends' listening. */
export function availableGenres(userId: string): string[] {
  const counts = new Map<string, number>();
  for (const [g, w] of Object.entries(getProfile(userId))) counts.set(g, (counts.get(g) ?? 0) + w);
  for (const f of friendIds(userId)) {
    for (const t of getPoolTracks(f)) for (const g of t.genres) counts.set(g, (counts.get(g) ?? 0) + t.weight * 0.2);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([g]) => g);
}

export async function previewBuild(userId: string, genres: string[], size: number) {
  const heard = heardKeys(userId);
  const others = friendIds(userId).map((id) => ({ userId: id, profile: getProfile(id), tracks: getPoolTracks(id) }));
  const { items, missing, variety } = buildPlaylist({ myProfile: getProfile(userId), heard, others, genres, size });

  // Not enough from friends yet (common while the app has few users): top up from the service's catalog,
  // still skipping songs the user already knows.
  if (Object.keys(missing).length) {
    const { provider, token } = await serviceFor(userId);
    const taken = new Set([...heard, ...items.map((i) => i.key)]);
    for (const [genre, n] of Object.entries(missing)) {
      try {
        // Search results often bunch up on one album, so pull extra and keep only varied picks.
        const found = await provider.searchByGenre(token, genre, Math.min(100, n * 6));
        let added = 0;
        for (const relaxed of [false, true]) {
          for (const t of found) {
            if (added >= n) break;
            const key = trackKey(t);
            const ref = { provider: provider.id, providerTrackId: t.providerTrackId, isrc: t.isrc, title: t.title, artist: t.artist, imageUrl: t.imageUrl, albumId: t.albumId };
            if (taken.has(key) || !variety.allows(ref, relaxed)) continue;
            taken.add(key);
            variety.add(ref);
            items.push({ key, ref, genres: t.genres, score: 0, from: [], forGenre: genre });
            added++;
          }
        }
      } catch {
        // Catalog top-up is best effort.
      }
    }
  }
  const out = interleave(items).slice(0, size);
  const catalogCount = out.filter((i) => !i.from.length).length;
  return { items: out, fromFriends: out.length - catalogCount, fromCatalog: catalogCount };
}

export function previewGroup(groupId: string, userId: string, size: number): PlaylistItem[] | null {
  const g = groupForMember(groupId, userId);
  if (!g) return null;
  return groupPlaylist({
    viewerProfile: getProfile(userId),
    members: g.members.map((m) => ({ userId: m.id, tracks: getPoolTracks(m.id) })),
    mutes: getMutes(groupId, userId),
    size,
  });
}

/** Accepts playlist items posted back by the browser, keeping only the fields we need. */
export function sanitizeItems(raw: unknown): PlaylistItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_SIZE).flatMap((r) => {
    const ref = r?.ref;
    if (!ref || typeof ref.providerTrackId !== "string" || typeof ref.title !== "string" || typeof ref.artist !== "string") return [];
    return [{
      key: String(r.key ?? ""),
      ref: {
        provider: String(ref.provider), providerTrackId: ref.providerTrackId, isrc: ref.isrc ?? null, title: ref.title, artist: ref.artist,
        imageUrl: typeof ref.imageUrl === "string" && ref.imageUrl.startsWith("https://") ? ref.imageUrl : null,
        albumId: typeof ref.albumId === "string" ? ref.albumId : null,
      },
      genres: [],
      score: 0,
      from: [],
    }];
  });
}
