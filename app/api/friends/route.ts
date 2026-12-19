import { NextResponse } from "next/server";
import { withUser, fail } from "@/lib/api";
import { addFriend, removeFriend } from "@/lib/data";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  return withUser(async (u) => {
    const { userId, remove } = await req.json();
    if (typeof userId !== "string" || userId === u.id || !db().prepare("SELECT 1 FROM users WHERE id = ?").get(userId)) return fail("Unknown user");
    if (remove) removeFriend(u.id, userId);
    else addFriend(u.id, userId);
    return NextResponse.json({ ok: true });
  });
}
