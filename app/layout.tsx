import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Taste Map",
  description: "Map your music taste, compare it with friends, and build playlists together.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href={user ? "/dashboard" : "/"} className="brand">Taste Map</Link>
          {user && (
            <>
              <Link href="/dashboard">My chart</Link>
              <Link href="/build">Build a playlist</Link>
              <form action="/api/auth/logout" method="post">
                <button className="ghost" type="submit">Sign out</button>
              </form>
            </>
          )}
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
