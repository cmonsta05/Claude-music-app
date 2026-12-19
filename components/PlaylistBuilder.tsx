"use client";

import { useState } from "react";
import type { PlaylistItem } from "@/lib/matching";
import TrackList from "./TrackList";
import SaveButton from "./SaveButton";
import { colorFor } from "@/lib/colors";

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
    <div className="live-grid" style={{ gridTemplateColumns: "minmax(300px, 1fr) minmax(0, 1.4fr)", alignItems: "start" }}>
      <div className="stack" style={{ gap: 20 }}>
        <section className="panel reveal">
          <div className="panel-head"><h2>1. Pick genres</h2><span className="muted small">{picked.length}/6</span></div>
          <p className="muted small" style={{ marginTop: -6 }}>One genre makes a pure playlist. Pick up to six for a blend.</p>
          <div className="row">
            {options.map((g) => (
              <button key={g} className={`chip ${picked.includes(g) ? "on" : ""}`} onClick={() => toggle(g)}>{g}</button>
            ))}
          </div>
          <form
            className="row"
            style={{ marginTop: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              const g = custom.trim().toLowerCase();
              if (g && !picked.includes(g)) toggle(g);
              setCustom("");
            }}
          >
            <input type="text" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or type a genre, e.g. classic rock" style={{ flex: 1 }} />
            <button className="ghost" type="submit">Add</button>
          </form>
        </section>

        <section className="panel reveal" style={{ "--i": 1 } as React.CSSProperties}>
          <div className="panel-head"><h2>2. Your mix</h2></div>
          {picked.length ? (
            <>
              <div className="blend">
                {picked.map((g) => <i key={g} style={{ flex: 1, background: colorFor(g) }} title={g} />)}
              </div>
              <div className="row small" style={{ marginTop: 10 }}>
                {picked.map((g) => (
                  <span key={g} className="row" style={{ gap: 6 }}>
                    <span className="dot" style={{ background: colorFor(g), margin: 0 }} />
                    {g} {Math.round(100 / picked.length)}%
                  </span>
                ))}
              </div>
            </>
          ) : <p className="muted small">Pick a genre to see your mix.</p>}
          <div className="stack" style={{ marginTop: 18 }}>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={picked.join(" + ") || "Playlist name"} />
            <div className="row">
              <label className="small muted row" style={{ gap: 8 }}>
                Songs
                <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
                  {[15, 30, 50, 75, 100].map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <button onClick={build} disabled={!picked.length || busy} style={{ flex: 1 }}>
                {busy ? "Building..." : result ? "Rebuild" : "Build playlist"}
              </button>
            </div>
          </div>
          {error && <p className="error">{error}</p>}
        </section>
      </div>

      <section className="panel reveal" style={{ "--i": 2, minHeight: 300 } as React.CSSProperties}>
        <div className="panel-head"><h2>3. Your playlist</h2>{result && <span className="muted small">{result.items.length} songs</span>}</div>
        {result ? (
          <>
            <p className="muted small" style={{ marginTop: -6 }}>
              {result.fromFriends} from friends with similar taste
              {result.fromCatalog ? `, ${result.fromCatalog} new picks from the catalog` : ""}. Songs you already play are left out.
            </p>
            <SaveButton url="/api/playlists/save" items={result.items} name={name || picked.join(" + ")} genres={picked} />
            <div style={{ marginTop: 12 }}><TrackList items={result.items} /></div>
          </>
        ) : (
          <div className="empty" style={{ padding: "50px 10px" }}>
            <div className="big gradient-text">♫</div>
            <p className="muted">Pick genres and hit Build. Your playlist shows up here.</p>
          </div>
        )}
      </section>
    </div>
  );
}
