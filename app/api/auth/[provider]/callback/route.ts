import { NextResponse, type NextRequest } from "next/server";
import { getProvider } from "@/lib/providers";
import { upsertUserFromLogin, syncListening } from "@/lib/data";
import { startSession } from "@/lib/session";
import { appUrl, safeNext } from "@/lib/api";

export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider: id } = await ctx.params;
  const provider = getProvider(id);
  const q = req.nextUrl.searchParams;
  let saved: { state?: string; next?: string } = {};
  try { saved = JSON.parse(req.cookies.get("oauth")?.value ?? "{}"); } catch {}

  if (!provider || q.get("error") || !q.get("code") || q.get("state") !== saved.state) {
    return NextResponse.redirect(`${appUrl()}/?error=signin`);
  }
  try {
    const tokens = await provider.exchangeCode(q.get("code")!, `${appUrl()}/api/auth/${id}/callback`);
    const profile = await provider.profile(tokens.accessToken);
    const userId = upsertUserFromLogin(provider.id, profile, tokens);
    await startSession(userId);
    await syncListening(userId, true, 8_000).catch((e) => console.error("First sync failed", e));
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(`${appUrl()}/?error=signin`);
  }
  const res = NextResponse.redirect(appUrl() + safeNext(saved.next));
  res.cookies.delete("oauth");
  return res;
}
