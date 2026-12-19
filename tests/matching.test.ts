import { describe, expect, it } from "vitest";
import { buildPlaylist, genreMatches, groupPlaylist, type PoolTrack } from "@/lib/matching";
import { profileFromListening, topGenres, trackKey, type GenreProfile } from "@/lib/taste";

const track = (ownerId: string, title: string, artist: string, genres: string[], weight = 1, provider = "spotify"): PoolTrack => ({
  key: trackKey({ title, artist }),
  ownerId,
  ref: { provider, providerTrackId: `${provider}-${title}`, isrc: null, title, artist },
  genres,
  weight,
});

describe("taste", () => {
  it("scales the top genre to 100 and keeps six corners", () => {
    const p = profileFromListening({
      artists: "abcdefgh".split("").map((g, i) => ({ name: g, genres: [`genre ${g}`], weight: 8 - i, imageUrl: null })),
      tracks: [],
      recent: [],
    });
    const top = topGenres(p);
    expect(top).toHaveLength(6);
    expect(top[0]).toEqual({ genre: "genre a", score: 100 });
  });

  it("matches the same song across services and remasters", () => {
    expect(trackKey({ title: "Hold On - 2011 Remaster", artist: "Wilson Phillips" })).toBe(
      trackKey({ title: "Hold On", artist: "Wilson Phillips, Someone" }),
    );
  });

  it("matches broader genres to sub-genres only", () => {
    expect(genreMatches(["classic rock"], "rock")).toBe(true);
    expect(genreMatches(["rock"], "classic rock")).toBe(false);
    expect(genreMatches(["rockabilly"], "rock")).toBe(false);
  });
});

describe("buildPlaylist", () => {
  const others: { userId: string; profile: GenreProfile; tracks: PoolTrack[] }[] = [
    { userId: "twin", profile: { funk: 10, soul: 5 }, tracks: [track("twin", "A", "X", ["funk"], 1), track("twin", "B", "Y", ["funk"], 0.5)] },
    { userId: "opposite", profile: { metal: 10 }, tracks: [track("opposite", "C", "Z", ["funk"], 1)] },
  ];

  it("favors similar listeners and skips songs already heard", () => {
    const { items } = buildPlaylist({ myProfile: { funk: 8, soul: 4 }, heard: new Set([trackKey({ title: "B", artist: "Y" })]), others, genres: ["funk"], size: 5 });
    expect(items.map((i) => i.ref.title)).toEqual(["A", "C"]);
  });

  it("reports how many songs are missing so the catalog can top up", () => {
    const { missing } = buildPlaylist({ myProfile: {}, heard: new Set(), others, genres: ["funk", "jazz"], size: 6 });
    expect(missing).toEqual({ jazz: 3 });
  });
});

describe("groupPlaylist", () => {
  const members = [
    { userId: "me", tracks: [track("me", "Mine", "M", ["pop"])] },
    { userId: "sam", tracks: [track("sam", "Rock1", "R", ["rock"]), track("sam", "Rap1", "P", ["rap"], 1, "apple")] },
  ];

  it("includes everyone by default, across services", () => {
    const items = groupPlaylist({ viewerProfile: { pop: 1 }, members, mutes: [], size: 10 });
    expect(items.map((i) => i.ref.title).sort()).toEqual(["Mine", "Rap1", "Rock1"]);
  });

  it("muting a person removes their songs from my version", () => {
    const items = groupPlaylist({ viewerProfile: {}, members, mutes: [{ userId: "sam", genre: "" }], size: 10 });
    expect(items.map((i) => i.ref.title)).toEqual(["Mine"]);
  });

  it("muting one corner removes only that genre of theirs", () => {
    const items = groupPlaylist({ viewerProfile: {}, members, mutes: [{ userId: "sam", genre: "rap" }], size: 10 });
    expect(items.map((i) => i.ref.title).sort()).toEqual(["Mine", "Rock1"]);
  });
});

import { cleanTags } from "@/lib/genres";

describe("genre tags", () => {
  it("keeps real genres and drops junk tags", () => {
    const tags = [
      { name: "Funk", count: 100 }, { name: "seen live", count: 90 }, { name: "70s", count: 80 },
      { name: "soul", count: 60 }, { name: "american", count: 50 }, { name: "new orleans funk", count: 40 }, { name: "rare", count: 2 },
    ];
    expect(cleanTags(tags, 10)).toEqual(["funk", "soul", "new orleans funk"]);
  });
});

import { interleave } from "@/lib/matching";

describe("variety", () => {
  const onAlbum = (ownerId: string, title: string, artist: string, album: string, genres: string[], w = 1): PoolTrack => {
    const t = track(ownerId, title, artist, genres, w);
    return { ...t, ref: { ...t.ref, albumId: album } };
  };

  it("takes one song per album unless there's no other way to fill the list", () => {
    const others = [{ userId: "f", profile: { funk: 1 }, tracks: [
      onAlbum("f", "A1", "X", "alb1", ["funk"], 1), onAlbum("f", "A2", "Y", "alb1", ["funk"], 0.9), onAlbum("f", "B1", "Z", "alb2", ["funk"], 0.5),
    ] }];
    const two = buildPlaylist({ myProfile: {}, heard: new Set(), others, genres: ["funk"], size: 2 });
    expect(two.items.map((i) => i.ref.title)).toEqual(["A1", "B1"]);
    const three = buildPlaylist({ myProfile: {}, heard: new Set(), others, genres: ["funk"], size: 3 });
    expect(three.items).toHaveLength(3);
  });

  it("weaves genres together and never repeats an artist back to back", () => {
    const mk = (title: string, artist: string, g: string) => ({ ...track("f", title, artist, [g]), score: 1, from: ["f"], forGenre: g });
    const items = [mk("r1", "R", "rock"), mk("r2", "R", "rock"), mk("r3", "S", "rock"), mk("f1", "F", "funk"), mk("f2", "G", "funk"), mk("j1", "J", "jazz")];
    const out = interleave(items);
    expect(out).toHaveLength(6);
    for (let i = 1; i < out.length; i++) {
      expect(out[i].forGenre === out[i - 1].forGenre && out[i].ref.artist === out[i - 1].ref.artist).toBe(false);
    }
    // No genre runs three in a row.
    for (let i = 2; i < out.length; i++) {
      expect(out[i].forGenre === out[i - 1].forGenre && out[i].forGenre === out[i - 2].forGenre).toBe(false);
    }
  });
});
