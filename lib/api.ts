import { NextResponse } from "next/server";
import { currentUser, type User } from "./session";

export const appUrl = () => (process.env.APP_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");

/** 303 redirect after a form post, so refresh doesn't re-submit. */
export const back = (path: string) => NextResponse.redirect(appUrl() + path, 303);

export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/** Runs a route handler only for signed-in users; turns thrown errors into JSON. */
export async function withUser(fn: (u: User) => Promise<Response> | Response): Promise<Response> {
  const u = await currentUser();
  if (!u) return fail("Please sign in", 401);
  try {
    return await fn(u);
  } catch (e) {
    console.error(e);
    return fail(e instanceof Error ? e.message : "Something went wrong", 500);
  }
}

/** Only allow redirects back into our own app. */
export const safeNext = (n: string | null | undefined) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard");
