import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, newId, now } from "./db";

const COOKIE = "session";
const THIRTY_DAYS = 30 * 24 * 3600 * 1000;

export interface User {
  id: string;
  display_name: string;
  image_url: string | null;
  tracking_paused: number;
  last_synced_at: number | null;
  genres_pending: number;
  sync_version: number;
  phone: string | null;
}

export async function startSession(userId: string) {
  const token = newId(24);
  db().prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(token, userId, now() + THIRTY_DAYS);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.APP_URL?.startsWith("https://") ?? false,
    path: "/",
    maxAge: THIRTY_DAYS / 1000,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token = ?").run(token);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (
    (db()
      .prepare(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`,
      )
      .get(token, now()) as User | undefined) ?? null
  );
}

/** For pages: send signed-out visitors to the sign-in page, then back here. */
export async function requireUser(returnTo: string): Promise<User> {
  const u = await currentUser();
  if (!u) redirect(`/?next=${encodeURIComponent(returnTo)}`);
  return u;
}
