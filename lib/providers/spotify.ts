import type { ListeningSnapshot, MusicProvider, ProviderTrack, TokenSet, TrackRef } from "./types";

// Uses only endpoints available to Spotify "Personal tier" apps as of Dec 2026
// (no recommendations, audio features, related artists, or artist genres).
const API = "https://api.spotify.com/v1";
const SCOPES = [
  "user-top-read",
  "user-read-recently-played",
  "playlist-modify-private",
  "playlist-modify-public",
].join(" ");

const clientId = () => process.env.SPOTIFY_CLIENT_ID ?? "";
const clientSecret = () => process.env.SPOTIFY_CLIENT_SECRET ?? "";

async function api<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path.startsWith("http") ? path : API + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Spotify ${init?.method ?? "GET"} ${path} failed: ${res.status} ${await res.text()}`);
  return (res.status === 204 ? null : await res.json()) as T;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenSet & { refresh_token?: string }> {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + Buffer.from(`${clientId()}:${clientSecret()}`).toString("base64"),
    },
    body: new URLSearchParams(body),
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status} ${await res.text()}`);
  const j = await res.json();
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token ?? null,
    expiresAt: Date.now() + (j.expires_in - 60) * 1000,
  };
}

interface SpImage { url: string; width?: number }
interface SpArtist { id: string; name: string; genres?: string[]; images?: SpImage[] }
interface SpTrack {
  id: string;
  name: string;
  artists: { id: string; name: string }[];
  album?: { id?: string; images?: SpImage[] };
  external_ids?: { isrc?: string };
}

/** Picks a mid-size image (about 300px) when several sizes are offered. */
const pickImage = (imgs?: SpImage[]) => (imgs?.length ? (imgs[1] ?? imgs[0]).url : null);

function toTrack(t: SpTrack, genres: Map<string, string[]>): ProviderTrack {
  const g = [...new Set(t.artists.flatMap((a) => genres.get(a.id) ?? []))];
  return {
    providerTrackId: t.id,
    isrc: t.external_ids?.isrc ?? null,
    title: t.name,
    artist: t.artists.map((a) => a.name).join(", "),
    artistNames: t.artists.map((a) => a.name),
    genres: g,
    imageUrl: pickImage(t.album?.images),
    albumId: t.album?.id ?? null,
  };
}

export const spotify: MusicProvider = {
  id: "spotify",
  name: "Spotify",
  available: true,

  authUrl(state, redirectUri) {
    const q = new URLSearchParams({
      client_id: clientId(),
      response_type: "code",
      redirect_uri: redirectUri,
      scope: SCOPES,
      state,
    });
    return `https://accounts.spotify.com/authorize?${q}`;
  },

  exchangeCode(code, redirectUri) {
    return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  },

  async refresh(tokens) {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refreshToken ?? "" });
    return { ...t, refreshToken: t.refreshToken ?? tokens.refreshToken };
  },

  async profile(token) {
    const me = await api<{ id: string; display_name: string | null; images?: { url: string }[] }>(token, "/me");
    return { providerUserId: me.id, displayName: me.display_name ?? me.id, imageUrl: me.images?.[0]?.url ?? null };
  },

  async listening(token): Promise<ListeningSnapshot> {
    const genres = new Map<string, string[]>();
    const artistWeight = new Map<string, { name: string; weight: number; imageUrl: string | null }>();
    const addArtist = (a: { id: string; name: string; images?: SpImage[] }, w: number) => {
      const cur = artistWeight.get(a.id);
      artistWeight.set(a.id, { name: a.name, weight: (cur?.weight ?? 0) + w, imageUrl: cur?.imageUrl ?? pickImage(a.images) });
    };

    // Recent taste counts more than long-term taste.
    const terms: [string, number][] = [["short_term", 1], ["medium_term", 0.6]];
    for (const [term, tw] of terms) {
      const top = await api<{ items: SpArtist[] }>(token, `/me/top/artists?time_range=${term}&limit=50`);
      top.items.forEach((a, i) => {
        if (a.genres?.length) genres.set(a.id, a.genres); // usually absent for Personal-tier apps
        addArtist(a, tw * (1 - i / 50));
      });
    }

    const trackWeight = new Map<string, { t: SpTrack; weight: number }>();
    const addTrack = (t: SpTrack, w: number) => {
      if (!t?.id) return;
      const cur = trackWeight.get(t.id);
      trackWeight.set(t.id, { t, weight: (cur?.weight ?? 0) + w });
      t.artists.forEach((a, i) => addArtist(a, i === 0 ? w * 0.3 : w * 0.1));
    };
    for (const [term, tw] of terms) {
      const top = await api<{ items: SpTrack[] }>(token, `/me/top/tracks?time_range=${term}&limit=50`);
      top.items.forEach((t, i) => addTrack(t, tw * (1 - i / 50)));
    }
    const recent = await api<{ items: { track: SpTrack; played_at: string }[] }>(token, `/me/player/recently-played?limit=50`);
    recent.items.forEach((r) => addTrack(r.track, 0.5));

    return {
      artists: [...artistWeight].map(([id, a]) => ({ name: a.name, genres: genres.get(id) ?? [], weight: a.weight, imageUrl: a.imageUrl })),
      tracks: [...trackWeight.values()].map(({ t, weight }) => ({ ...toTrack(t, genres), weight })),
      recent: recent.items.filter((r) => r.track?.id).map((r) => ({
        title: r.track.name,
        artist: r.track.artists.map((a) => a.name).join(", "),
        imageUrl: pickImage(r.track.album?.images),
        playedAt: Date.parse(r.played_at),
      })),
    };
  },

  async searchByGenre(token, genre, limit) {
    const out: ProviderTrack[] = [];
    // Search returns at most 10 per page for Personal-tier apps.
    for (let offset = 0; out.length < limit && offset < 100; offset += 10) {
      const q = new URLSearchParams({ q: `genre:"${genre}"`, type: "track", limit: "10", offset: String(offset) });
      const j = await api<{ tracks: { items: SpTrack[] } }>(token, `/search?${q}`);
      if (!j.tracks.items.length) break;
      for (const t of j.tracks.items) out.push({ ...toTrack(t, new Map()), genres: [genre] });
    }
    return out.slice(0, limit);
  },

  async resolve(token, track: TrackRef) {
    if (track.provider === "spotify") return track.providerTrackId;
    const queries = [
      track.isrc ? `isrc:${track.isrc}` : null,
      `track:"${track.title}" artist:"${track.artist.split(",")[0]}"`,
    ].filter(Boolean) as string[];
    for (const q of queries) {
      const j = await api<{ tracks: { items: SpTrack[] } }>(token, `/search?${new URLSearchParams({ q, type: "track", limit: "1" })}`);
      if (j.tracks.items[0]) return j.tracks.items[0].id;
    }
    return null;
  },

  async createPlaylist(token, name, description, trackIds) {
    const pl = await api<{ id: string; external_urls: { spotify: string } }>(token, "/me/playlists", {
      method: "POST",
      body: JSON.stringify({ name, description, public: false }),
    });
    for (let i = 0; i < trackIds.length; i += 100) {
      await api(token, `/playlists/${pl.id}/items`, {
        method: "POST",
        body: JSON.stringify({ uris: trackIds.slice(i, i + 100).map((id) => `spotify:track:${id}`) }),
      });
    }
    return pl.external_urls.spotify;
  },
};
