import type { MusicProvider } from "./types";
import { spotify } from "./spotify";

// To add Apple Music or SoundCloud: implement MusicProvider in a new file and add it here.
export const providers: Record<string, MusicProvider> = { spotify };

/** Shown on the sign-in page so people know what's coming. */
export const comingSoon = ["Apple Music", "SoundCloud"];

export function getProvider(id: string): MusicProvider | null {
  const p = providers[id];
  return p && p.available ? p : null;
}

export type { MusicProvider, TrackRef } from "./types";
