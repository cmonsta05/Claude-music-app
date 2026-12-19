import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { providers, comingSoon } from "@/lib/providers";
import { safeNext } from "@/lib/api";

export default async function Home({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  const q = next ? `?next=${encodeURIComponent(safeNext(next))}` : "";
  return (
    <div className="hero">
      <div className="eyebrow">Your music, mapped</div>
      <h1>See your taste. <span className="gradient-text">Share it.</span> Build playlists together.</h1>
      <p className="muted">
        Connect your music service to get a live chart of your top genres, compare it with friends,
        and make playlists from what people with similar taste are playing.
      </p>
      {error && <p className="error">Sign-in didn&apos;t work. Please try again.</p>}
      <div className="row" style={{ justifyContent: "center", marginTop: 24 }}>
        {Object.values(providers).filter((p) => p.available).map((p) => (
          <a key={p.id} className="btn" href={`/api/auth/${p.id}/login${q}`}>Continue with {p.name}</a>
        ))}
        {comingSoon.map((name) => (
          <button key={name} className="ghost" disabled>{name} (coming soon)</button>
        ))}
      </div>
    </div>
  );
}
