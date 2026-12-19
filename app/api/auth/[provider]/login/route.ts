import { NextResponse, type NextRequest } from "next/server";
import { getProvider } from "@/lib/providers";
import { newId } from "@/lib/db";
import { appUrl, safeNext } from "@/lib/api";

export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider: id } = await ctx.params;
  const provider = getProvider(id);
  if (!provider) return NextResponse.json({ error: "Unknown service" }, { status: 404 });
  const state = newId(16);
  const res = NextResponse.redirect(provider.authUrl(state, `${appUrl()}/api/auth/${id}/callback`));
  res.cookies.set("oauth", JSON.stringify({ state, next: safeNext(req.nextUrl.searchParams.get("next")) }), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 600,
  });
  return res;
}
