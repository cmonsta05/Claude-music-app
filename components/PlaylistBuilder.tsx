"use client";

import { useState } from "react";
import type { PlaylistItem } from "@/lib/matching";
import TrackList from "./TrackList";
import SaveButton from "./SaveButton";

/** Pick one genre for a pure playlist, or several for an even blend. */
export default function PlaylistBuilder({ genres }: { genres: string[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [size, setSize] = useState(30);
  const [name, setName] = useState("");
  const [result, setResult] = useState<{ items: PlaylistItem[]; fromFriends: number; fromCatalog: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggle = (g: string) => setPicked((p) => (p.includes(g) ? p.filter((x) => x !== g) : p.length < 6 ? [...p, g] : p));
  const options = [...new Set([...picked, ...genres])].slice(0, 40);

  async function build() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/playlists/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ genres: picked, size }),
    });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error);
    setResult(j);
  }

  return (
    <>
      <section className="panel">
        <h2>1. Pick genres</h2>
        <p className="muted small">One genre makes a pure playlist. Pick up to six for a blend.</p>
        <div className="row">
          {options.map((g) => (
            <button key={g} className={`chip ${picked.includes(g) ? "on" : ""}`} onClick={() => toggle(g)}>{g}</button>
          ))}
        </div>
        <form
          className="row"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const g = custom.trim().toLowerCase();
            if (g && !picked.includes(g)) toggle(g);
            setCustom("");
          }}
        >
          <input type="text" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or type a genre, e.g. classic rock" />
          <button className="ghost" type="submit">Add</button>
        </form>
      </section>

      <section className="panel">
        <h2>2. Build it</h2>
        <div className="row">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={picked.join(" + ") || "Playlist name"} />
          <label className="small muted">
            Songs{" "}
            <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
              {[15, 30, 50, 75, 100].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <button onClick={build} disabled={!picked.length || busy}>{busy ? "Building..." : result ? "Rebuild" : "Build playlist"}</button>
        </div>
        {error && <p className="error">{error}</p>}
        {result && (
          <>
            <p className="muted small">
              {result.fromFriends} songs from friends with similar taste
              {result.fromCatalog ? `, ${result.fromCatalog} new picks from the catalog to fill it out` : ""}. Songs you already
              play are left out.
            </p>
            <SaveButton url="/api/playlists/save" items={result.items} name={name || picked.join(" + ")} />
            <TrackList items={result.items} />
          </>
        )}
      </section>
    </>
  );
}
