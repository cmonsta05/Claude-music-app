import { NextResponse } from "next/server";
import { withUser, fail } from "@/lib/api";
import { groupForMember, savePlaylist } from "@/lib/data";
import { clampSize, previewGroup, sanitizeItems } from "@/lib/playlists";

/** Preview the signed-in user's personal version of the group playlist. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    const size = clampSize(new URL(req.url).searchParams.get("size"));
    const items = previewGroup((await ctx.params).id, u.id, size);
    if (!items) return fail("Not in this group", 403);
    return NextResponse.json({ items });
  });
}

/** Save the previewed personal version to the user's music service. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    const g = groupForMember((await ctx.params).id, u.id);
    if (!g) return fail("Not in this group", 403);
    const body = await req.json();
    const items = sanitizeItems(body.items);
    const genres = (Array.isArray(body.genres) ? body.genres : []).map(String);
    const result = await savePlaylist(u.id, `${g.group.name} (my mix)`, "Group playlist, personalized for me", items, { kind: "group", groupId: g.group.id, genres });
    return NextResponse.json(result);
  });
}
