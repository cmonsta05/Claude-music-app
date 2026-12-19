import type { ListeningSnapshot } from "./providers/types";

export type GenreProfile = Record<string, number>;

/** Weight per genre. Artists tagged with many genres spread their weight thinner. */
export function profileFromListening(snap: ListeningSnapshot): GenreProfile {
  const p: GenreProfile = {};
  for (const a of snap.artists) {
    if (!a.genres.length) continue;
    const share = a.weight / Math.sqrt(a.genres.length);
    for (const g of a.genres) p[g] = (p[g] ?? 0) + share;
  }
  return p;
}

/** The six corners of the chart, scaled so the strongest genre = 100. */
export function topGenres(p: GenreProfile, n = 6): { genre: string; score: number }[] {
  const sorted = Object.entries(p).sort((a, b) => b[1] - a[1]).slice(0, n);
  const max = sorted[0]?.[1] ?? 1;
  return sorted.map(([genre, w]) => ({ genre, score: Math.round((w / max) * 100) }));
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s*[\(\[].*?(feat|with|remaster|version|edit|mix).*?[\)\]]/g, "")
    .replace(/\s+-\s+.*(remaster|version|edit|mix|live).*$/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Service-neutral id for a song, built from main artist + cleaned title, so the same song
 * matches across Spotify, Apple Music, etc. and across remasters/re-releases (which get new ISRCs).
 */
export function trackKey(t: { title: string; artist: string }): string {
  return `${norm(t.artist.split(",")[0])}|${norm(t.title)}`;
}

/** Taste match as a friendly 0-100 score (square root spreads out the low end of cosine similarity). */
export function tasteMatch(a: GenreProfile, b: GenreProfile): number {
  return Math.round(Math.sqrt(Math.max(0, cosine(a, b))) * 100);
}

export function cosine(a: GenreProfile, b: GenreProfile): number {
  let dot = 0, na = 0, nb = 0;
  for (const [g, w] of Object.entries(a)) {
    na += w * w;
    if (b[g]) dot += w * b[g];
  }
  for (const w of Object.values(b)) nb += w * w;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
