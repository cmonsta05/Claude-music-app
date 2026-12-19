// Every music service plugs in by implementing this interface.
// The rest of the app only ever talks to MusicProvider, never to Spotify directly.

export interface TokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number; // ms epoch
}

export interface ProviderProfile {
  providerUserId: string;
  displayName: string;
  imageUrl: string | null;
}

/** A song as one service describes it. */
export interface ProviderTrack {
  providerTrackId: string;
  isrc: string | null;
  title: string;
  artist: string;
  /** Each artist separately (names can contain commas). */
  artistNames: string[];
  /** May be empty: the app fills genres in from artist names when the service doesn't provide them. */
  genres: string[];
  imageUrl: string | null;
  albumId: string | null;
}

/** What a user has been listening to, with a weight per artist/track (higher = more). */
export interface ListeningSnapshot {
  artists: { name: string; genres: string[]; weight: number; imageUrl: string | null }[];
  tracks: (ProviderTrack & { weight: number })[];
  /** Most recent plays, newest first. */
  recent: { title: string; artist: string; imageUrl: string | null; playedAt: number }[];
}

/** Enough to find the same song on any service. */
export interface TrackRef {
  provider: string;
  providerTrackId: string;
  isrc: string | null;
  title: string;
  artist: string;
  imageUrl?: string | null;
  albumId?: string | null;
}

export interface MusicProvider {
  id: string;
  name: string;
  available: boolean;
  authUrl(state: string, redirectUri: string): string;
  exchangeCode(code: string, redirectUri: string): Promise<TokenSet>;
  refresh(tokens: TokenSet): Promise<TokenSet>;
  profile(accessToken: string): Promise<ProviderProfile>;
  listening(accessToken: string): Promise<ListeningSnapshot>;
  /** Songs in a genre from the service's catalog, used only when our own pool is thin. */
  searchByGenre(accessToken: string, genre: string, limit: number): Promise<ProviderTrack[]>;
  /** Find this service's id for a song (which may have come from another service). */
  resolve(accessToken: string, track: TrackRef): Promise<string | null>;
  createPlaylist(accessToken: string, name: string, description: string, trackIds: string[]): Promise<string>;
}
