import { NextResponse } from "next/server";
import { withUser, fail } from "@/lib/api";
import { groupForMember, setMute } from "@/lib/data";

// Mutes are personal: they only change the signed-in user's own version of the group playlist.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    const { id } = await ctx.params;
    const g = groupForMember(id, u.id);
    if (!g) return fail("Not in this group", 403);
    const { userId, genre = "", muted } = await req.json();
    if (!g.members.some((m) => m.id === userId) || userId === u.id) return fail("Can't mute that member");
    setMute(id, u.id, userId, String(genre), Boolean(muted));
    return NextResponse.json({ ok: true });
  });
}
