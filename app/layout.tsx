import type { Metadata } from "next";
import { Sora, Manrope } from "next/font/google";
import "./globals.css";
import { currentUser } from "@/lib/session";
import Sidebar from "@/components/Sidebar";

const display = Sora({ subsets: ["latin"], variable: "--font-display" });
const body = Manrope({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Taste Map",
  description: "Map your music taste, compare it with friends, and build playlists together.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <div className="aurora" aria-hidden><span /><span /><span /></div>
        <div className="stars" aria-hidden />
        {user ? (
          <div className="shell">
            <Sidebar name={user.display_name} imageUrl={user.image_url} />
            <main className="content">{children}</main>
          </div>
        ) : (
          <main>{children}</main>
        )}
      </body>
    </html>
  );
}
