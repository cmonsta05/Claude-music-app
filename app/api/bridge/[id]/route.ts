import { NextResponse } from "next/server";
import { withUser, fail } from "@/lib/api";
import { friendIds, getPoolTracks, getProfile, savePlaylist } from "@/lib/data";
import { bridgePlaylist } from "@/lib/matching";
import { clampSize, sanitizeItems } from "@/lib/playlists";
import { db } from "@/lib/db";

const friendName = (id: string) => (db().prepare("SELECT display_name FROM users WHERE id = ?").get(id) as { display_name: string } | undefined)?.display_name;

/** Preview a bridge from my taste to a friend's. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    const { id } = await ctx.params;
    if (!friendIds(u.id).includes(id)) return fail("You can only bridge to friends", 403);
    const size = clampSize(new URL(req.url).searchParams.get("size"));
    const items = bridgePlaylist({
      me: { userId: u.id, profile: getProfile(u.id), tracks: getPoolTracks(u.id) },
      friend: { userId: id, profile: getProfile(id), tracks: getPoolTracks(id) },
      size,
    });
    return NextResponse.json({ items });
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    const { id } = await ctx.params;
    if (!friendIds(u.id).includes(id)) return fail("You can only bridge to friends", 403);
    const body = await req.json();
    const genres = (Array.isArray(body.genres) ? body.genres : []).map(String);
    const name = `Bridge: ${u.display_name} → ${friendName(id) ?? "friend"}`;
    return NextResponse.json(await savePlaylist(u.id, name, "Starts in my taste and ends in my friend's", sanitizeItems(body.items), { kind: "bridge", genres }));
  });
}
