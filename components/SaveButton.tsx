"use client";

import Link from "next/link";
import { useState } from "react";
import type { PlaylistItem } from "@/lib/matching";

/** Saves the shown songs as a new playlist on the user's music service and adds it to their library here. */
export default function SaveButton({ url, items, name, genres }: { url: string; items: PlaylistItem[]; name?: string; genres: string[] }) {
  const [state, setState] = useState<{ busy?: boolean; link?: string; error?: string; note?: string }>({});
  async function save() {
    setState({ busy: true });
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items, name, genres }) });
    const j = await res.json();
    if (!res.ok) return setState({ error: j.error });
    setState({ link: j.url, note: j.skipped ? `${j.skipped} songs weren't on your service and were skipped.` : undefined });
  }
  if (state.link) {
    return (
      <p className="row">
        <span className="pill"><span className="pulse" /> Saved</span>
        <a href={state.link} target="_blank" rel="noreferrer">Open in Spotify</a>
        <Link href="/playlists">See it in your playlists</Link>
        {state.note && <span className="muted small">{state.note}</span>}
      </p>
    );
  }
  return (
    <span className="row">
      <button onClick={save} disabled={state.busy || !items.length}>{state.busy ? "Saving..." : "Save to Spotify"}</button>
      {state.error && <span className="error small">{state.error}</span>}
    </span>
  );
}
