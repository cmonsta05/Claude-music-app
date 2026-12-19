import { db, now } from "./db";

// Spotify stopped returning artist genres to Personal-tier apps in 2026, so we look genres up
// by artist name instead: Last.fm if a free API key is set (fast, best tags), else MusicBrainz (no key, slower).
// Results are cached per artist, so each artist is only looked up once.

const RETRY_EMPTY_AFTER_MS = 30 * 24 * 3600 * 1000;
const USER_AGENT = "TasteMap/0.1 (https://github.com/cmonsta05/Claude-music-app)";

// Tags people use that aren't genres.
const NOT_GENRES = new Set([
  "seen live", "favorites", "favourites", "favorite", "favourite", "love", "loved", "awesome", "beautiful", "cool",
  "female vocalists", "male vocalists", "female vocalist", "male vocalist", "vocalists", "singer-songwriter-ish",
  "spotify", "albums i own", "under 2000 listeners", "all", "music", "good", "best", "amazing", "check out",
  "american", "british", "uk", "usa", "us", "english", "canadian", "australian", "german", "french", "swedish",
  "irish", "scottish", "japanese", "korean", "brazilian", "mexican", "italian", "spanish", "dutch", "norwegian",
  "new york", "london", "los angeles", "atlanta", "chicago", "detroit", "california", "male", "female", "band", "bands",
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

async function fromLastfm(name: string, key: string): Promise<string[]> {
  const q = new URLSearchParams({ method: "artist.gettoptags", artist: name, api_key: key, format: "json", autocorrect: "1" });
  const res = await fetch(`https://ws.audioscrobbler.com/2.0/?${q}`, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Last.fm ${res.status}`);
  const j = await res.json();
  const tags = (j?.toptags?.tag ?? []) as { name: string; count: number | string }[];
  return cleanTags(tags.map((t) => ({ name: t.name, count: Number(t.count) })), 10);
}

async function fromMusicBrainz(name: string): Promise<string[]> {
  const q = new URLSearchParams({ query: `artist:"${name.replace(/"/g, "")}"`, fmt: "json", limit: "1" });
  const res = await fetch(`https://musicbrainz.org/ws/2/artist/?${q}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (res.status === 503) throw new Error("MusicBrainz rate limit");
  if (!res.ok) throw new Error(`MusicBrainz ${res.status}`);
  const a = (await res.json())?.artists?.[0];
  if (!a || a.score < 90) return [];
  return cleanTags(a.tags ?? [], 1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Genres for each artist name, most important artists first. Stops when the time budget runs out;
 * `complete` says whether every artist got looked up (the rest are picked up on the next refresh).
 */
export async function genresForArtists(names: string[], budgetMs: number): Promise<{ genres: Map<string, string[]>; complete: boolean }> {
  const d = db();
  const out = new Map<string, string[]>();
  const todo: string[] = [];
  const get = d.prepare("SELECT genres, fetched_at FROM artist_genres WHERE name_key = ?");
  for (const n of new Set(names)) {
    const row = get.get(nameKey(n)) as { genres: string; fetched_at: number } | undefined;
    const g: string[] | null = row ? JSON.parse(row.genres) : null;
    if (g && (g.length || now() - row!.fetched_at < RETRY_EMPTY_AFTER_MS)) out.set(n, g);
    else todo.push(n);
  }

  const put = d.prepare(
    `INSERT INTO artist_genres (name_key, genres, fetched_at) VALUES (?, ?, ?)
     ON CONFLICT (name_key) DO UPDATE SET genres = excluded.genres, fetched_at = excluded.fetched_at`,
  );
  const key = process.env.LASTFM_API_KEY;
  const deadline = Date.now() + budgetMs;
  // Last.fm allows several requests a second; MusicBrainz asks for at most one.
  const batch = key ? 5 : 1;
  const gap = key ? 250 : 1100;

  let i = 0;
  while (i < todo.length && Date.now() < deadline) {
    const chunk = todo.slice(i, i + batch);
    i += chunk.length;
    await Promise.all(
      chunk.map(async (n) => {
        try {
          const g = key ? await fromLastfm(n, key) : await fromMusicBrainz(n);
          put.run(nameKey(n), JSON.stringify(g), now());
          out.set(n, g);
        } catch (e) {
          console.warn(`Genre lookup failed for ${n}:`, e instanceof Error ? e.message : e);
        }
      }),
    );
    await sleep(gap);
  }
  return { genres: out, complete: i >= todo.length };
}
