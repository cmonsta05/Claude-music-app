import { db, now } from "./db";

// Spotify stopped returning artist genres to Personal-tier apps in 2026, so we look genres up by artist
// name on MusicBrainz (free, no key). Results are cached per artist, so each artist is only looked up once
// for everyone using the app. Lookups run in the background so pages never wait on them.

const RETRY_EMPTY_AFTER_MS = 30 * 24 * 3600 * 1000;
const USER_AGENT = "TasteMap/0.1 (https://github.com/cmonsta05/Claude-music-app)";
const MB_GAP_MS = 1050; // MusicBrainz asks for at most one request per second.

// Tags people use that aren't genres.
const NOT_GENRES = new Set([
  "seen live", "favorites", "favourites", "favorite", "favourite", "love", "loved", "awesome", "beautiful", "cool",
  "female vocalists", "male vocalists", "female vocalist", "male vocalist", "vocalists",
  "spotify", "albums i own", "under 2000 listeners", "all", "music", "good", "best", "amazing", "check out",
  "american", "british", "uk", "usa", "us", "english", "canadian", "australian", "german", "french", "swedish",
  "irish", "scottish", "japanese", "korean", "brazilian", "mexican", "italian", "spanish", "dutch", "norwegian",
  "new york", "london", "los angeles", "atlanta", "chicago", "detroit", "california", "male", "female", "band", "bands",
  "producer", "rapper", "singer", "composer", "dj", "multiple artists", "orchestra", "duo", "group",
]);

const nameKey = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();

export function cleanTags(tags: { name: string; count: number }[], minCount: number): string[] {
  return tags
    .filter((t) => t.count >= minCount)
    .sort((a, b) => b.count - a.count)
    .map((t) => t.name.toLowerCase().trim())
    .filter((t) => t.length > 1 && t.length < 30 && !NOT_GENRES.has(t) && !/^\d+s$/.test(t) && !/^\d{4}$/.test(t))
    .slice(0, 5);
}

async function fromMusicBrainz(name: string): Promise<string[]> {
  const q = new URLSearchParams({ query: `artist:"${name.replace(/"/g, "")}"`, fmt: "json", limit: "3" });
  const res = await fetch(`https://musicbrainz.org/ws/2/artist/?${q}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (res.status === 503) throw new Error("MusicBrainz rate limit");
  if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
  const artists = ((await res.json())?.artists ?? []) as { score: number; name: string; genres?: { name: string; count: number }[]; tags?: { name: string; count: number }[] }[];
  // Best exact-name match that actually has tags.
  const match = artists.find((a) => a.score >= 90 && nameKey(a.name) === nameKey(name) && (a.genres?.length || a.tags?.length))
    ?? artists.find((a) => a.score >= 95 && (a.genres?.length || a.tags?.length));
  if (!match) return [];
  return cleanTags(match.genres?.length ? match.genres : match.tags ?? [], 1);
}

/** Genres already known for these artists, and which ones still need a lookup. */
export function cachedGenres(names: string[]): { found: Map<string, string[]>; missing: string[] } {
  const get = db().prepare("SELECT genres, fetched_at FROM artist_genres WHERE name_key = ?");
  const found = new Map<string, string[]>();
  const missing: string[] = [];
  for (const n of new Set(names)) {
    const row = get.get(nameKey(n)) as { genres: string; fetched_at: number } | undefined;
    const g: string[] | null = row ? JSON.parse(row.genres) : null;
    if (row && g && (g.length || now() - row.fetched_at < RETRY_EMPTY_AFTER_MS)) found.set(n, g);
    else missing.push(n);
  }
  return { found, missing };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Shared across the whole server process (Next.js can load this file more than once).
declare global {
  var __genreJobs: Map<string, Promise<void>> | undefined;
}
const jobs = (globalThis.__genreJobs ??= new Map<string, Promise<void>>());

/**
 * Looks up the given artists in the background, one per second, most important first.
 * Calls onProgress every few artists and once at the end so the chart fills in as it goes.
 */
export function lookupInBackground(jobId: string, names: string[], onProgress: (done: boolean, ok: boolean) => void) {
  if (jobs.has(jobId) || !names.length) return;
  const put = db().prepare(
    `INSERT INTO artist_genres (name_key, genres, fetched_at) VALUES (?, ?, ?)
     ON CONFLICT (name_key) DO UPDATE SET genres = excluded.genres, fetched_at = excluded.fetched_at`,
  );
  let failures = 0;
  const job = (async () => {
    for (let i = 0; i < names.length; i++) {
      // Another user's job may have cached this artist already.
      if (cachedGenres([names[i]]).missing.length === 0) continue;
      try {
        put.run(nameKey(names[i]), JSON.stringify(await fromMusicBrainz(names[i])), now());
        failures = 0;
      } catch (e) {
        console.warn(`Genre lookup failed for ${names[i]}:`, e instanceof Error ? e.message : e);
        if (++failures >= 5) break; // Site down or unreachable: stop and try again next sync.
        await sleep(3000);
      }
      if (i % 6 === 5) onProgress(false, true);
      await sleep(MB_GAP_MS);
    }
  })().finally(() => {
    jobs.delete(jobId);
    if (failures) console.warn("Genre lookups stopped early; they'll resume next time the page loads.");
    onProgress(true, failures < 5);
  });
  jobs.set(jobId, job);
}

export const lookupRunning = (jobId: string) => jobs.has(jobId);
