import { redirect } from "next/navigation";
import TasteChart3D from "@/components/TasteChart3D";
import { currentUser } from "@/lib/session";
import { providers, comingSoon } from "@/lib/providers";
import { safeNext } from "@/lib/api";
import { PALETTE } from "@/lib/colors";

// Sample chart so visitors can see what they'll get.
const DEMO_AXES = ["funk", "classic rock", "neo soul", "indie pop", "jazz fusion", "new age pop"];
const DEMO = [
  { name: "You", color: PALETTE[0], values: [92, 70, 64, 48, 40, 55] },
  { name: "Friend", color: PALETTE[1], values: [40, 95, 30, 62, 20, 74] },
];

const DEMO_ARTISTS = [
  ["The Meters", "funk"], ["Vulfpeck", "funk"], ["Khruangbin", "funk"], ["Led Zeppelin", "classic rock"], ["Steely Dan", "classic rock"],
  ["D'Angelo", "neo soul"], ["Erykah Badu", "neo soul"], ["Tame Impala", "indie pop"], ["Glass Animals", "indie pop"],
  ["Snarky Puppy", "jazz fusion"], ["Daft Punk", "new age pop"], ["MGMT", "new age pop"],
].map(([name, g], i) => ({ name, genres: [g], weight: 5 - i * 0.3 }));

export default async function Home({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  if (await currentUser()) redirect(safeNext(next));
  const q = next ? `?next=${encodeURIComponent(safeNext(next))}` : "";
  return (
    <div className="hero page">
      <div className="row" style={{ justifyContent: "center", gap: 10, fontWeight: 700, fontSize: 18 }}>
        <span className="brand-mark" /> Taste Map
      </div>
      <h1>
        See your taste in <span className="gradient-text">3D</span>.<br />Build playlists together.
      </h1>
      <p>
        Connect your music service for a live map of your top genres. Compare it with friends, and make playlists from what
        people with similar taste are playing.
      </p>
      {error && <p className="error">Sign-in didn&apos;t work. Please try again.</p>}
      <div className="row" style={{ justifyContent: "center", marginTop: 28 }}>
        {Object.values(providers).filter((p) => p.available).map((p) => (
          <a key={p.id} className="btn" href={`/api/auth/${p.id}/login${q}`} style={{ padding: "13px 26px", fontSize: 15 }}>
            Continue with {p.name}
          </a>
        ))}
        {comingSoon.map((name) => (
          <button key={name} className="ghost" disabled>{name} soon</button>
        ))}
      </div>
      <div className="chart-preview panel">
        <TasteChart3D axes={DEMO_AXES} series={DEMO} live height={400} artists={DEMO_ARTISTS} />
      </div>
    </div>
  );
}
