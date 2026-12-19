import { describe, expect, it, vi } from "vitest";

process.env.DATABASE_FILE = ":memory:";

describe("background genre mapping", () => {
  it("looks up artists, then fills in the profile and song genres", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const tags: Record<string, { name: string; count: number }[]> = {
      "The Meters": [{ name: "funk", count: 5 }, { name: "seen live", count: 9 }],
      "Led Zeppelin": [{ name: "hard rock", count: 8 }, { name: "classic rock", count: 6 }],
    };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const name = decodeURIComponent(new URL(url).searchParams.get("query")!).match(/"(.*)"/)![1];
      return new Response(JSON.stringify({ artists: [{ name, score: 100, tags: tags[name] ?? [] }] }), { status: 200 });
    }));

    const { db } = await import("@/lib/db");
    const data = await import("@/lib/data");
    const userId = data.upsertUserFromLogin("spotify", { providerUserId: "x", displayName: "Colin", imageUrl: null },
      { accessToken: "a", refreshToken: "r", expiresAt: Date.now() + 1e6 });
    const d = db();
    d.prepare("INSERT INTO user_artists VALUES (?, 'The Meters', 5, '[]', NULL)").run(userId);
    d.prepare("INSERT INTO user_artists VALUES (?, 'Led Zeppelin', 3, '[]', NULL)").run(userId);
    d.prepare(`INSERT INTO user_tracks (user_id, track_key, provider, provider_track_id, title, artist, artist_names, genres, weight)
      VALUES (?, 'k', 'spotify', 't1', 'Cissy Strut', 'The Meters', '["The Meters"]', '[]', 1)`).run(userId);

    expect(data.startGenreLookups(userId)).toBe(true);
    await vi.runAllTimersAsync();
    await vi.waitFor(() => expect(data.getProfile(userId)).toHaveProperty("funk"));

    const p = data.getProfile(userId);
    expect(Object.keys(p).sort()).toEqual(["classic rock", "funk", "hard rock"]);
    expect(data.getPoolTracks(userId)[0].genres).toEqual(["funk"]);
    expect(data.listeningStats(userId).artistsMapped).toBe(2);
    expect((d.prepare("SELECT genres_pending FROM users WHERE id = ?").get(userId) as { genres_pending: number }).genres_pending).toBe(0);
    vi.useRealTimers();
  });
});
