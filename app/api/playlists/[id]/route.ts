import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { deleteSavedPlaylist } from "@/lib/data";

/** Removes a playlist from the app's library (it stays in the user's music service). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    deleteSavedPlaylist(u.id, (await ctx.params).id);
    return NextResponse.json({ ok: true });
  });
}
