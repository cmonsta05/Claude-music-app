import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { savePlaylist } from "@/lib/data";
import { sanitizeItems } from "@/lib/playlists";

export async function POST(req: Request) {
  return withUser(async (u) => {
    const body = await req.json();
    const name = String(body.name ?? "").trim().slice(0, 100) || "New mix";
    const genres = (Array.isArray(body.genres) ? body.genres : []).map(String);
    return NextResponse.json(await savePlaylist(u.id, name, "Built from friends with similar taste", sanitizeItems(body.items), { kind: "solo", genres }));
  });
}
