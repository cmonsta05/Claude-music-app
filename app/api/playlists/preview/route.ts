import { NextResponse } from "next/server";
import { withUser, fail } from "@/lib/api";
import { clampSize, previewBuild } from "@/lib/playlists";

export async function POST(req: Request) {
  return withUser(async (u) => {
    const body = await req.json();
    const genres = (Array.isArray(body.genres) ? body.genres : []).map(String).filter(Boolean).slice(0, 6);
    if (!genres.length) return fail("Pick at least one genre");
    return NextResponse.json(await previewBuild(u.id, genres, clampSize(body.size)));
  });
}
