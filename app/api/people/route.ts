import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { searchPeople } from "@/lib/data";

/** Search people on the app by name or exact phone number. */
export async function GET(req: Request) {
  return withUser((u) => NextResponse.json({ people: searchPeople(u.id, new URL(req.url).searchParams.get("q") ?? "") }));
}
