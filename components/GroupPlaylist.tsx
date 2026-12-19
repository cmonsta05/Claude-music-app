"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlaylistItem } from "@/lib/matching";
import TrackList from "./TrackList";
import SaveButton from "./SaveButton";

interface Props {
  groupId: string;
  viewerId: string;
  members: { id: string; name: string; genres: string[] }[];
  initialMutes: { userId: string; genre: string }[];
}

/** The most common genres in a list of songs, for labeling the saved playlist. */
function topItemGenres(items: PlaylistItem[]): string[] {
  const c = new Map<string, number>();
  for (const i of items) for (const g of i.genres) c.set(g, (c.get(g) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g]) => g);
}

/** Your personal version of the group playlist. Mutes here only change your version. */
export default function GroupPlaylist({ groupId, viewerId, members, initialMutes }: Props) {
  const [mutes, setMutes] = useState(initialMutes);
  const [size, setSize] = useState(30);
  const [items, setItems] = useState<PlaylistItem[] | null>(null);
  const names = Object.fromEntries(members.map((m) => [m.id, m.id === viewerId ? "you" : m.name]));

  const load = useCallback(async () => {
    const res = await fetch(`/api/groups/${groupId}/playlist?size=${size}`);
    if (res.ok) setItems((await res.json()).items);
  }, [groupId, size]);
  useEffect(() => { load(); }, [load, mutes]);

  const isMuted = (userId: string, genre = "") => mutes.some((m) => m.userId === userId && m.genre === genre);
  async function toggle(userId: string, genre = "") {
    const muted = !isMuted(userId, genre);
    await fetch(`/api/groups/${groupId}/mutes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, genre, muted }),
    });
    setMutes((m) => (muted ? [...m, { userId, genre }] : m.filter((x) => !(x.userId === userId && x.genre === genre))));
  }

  return (
    <>
      <div className="members">
        <p className="muted small">Tap a name to mute that person, or a genre to mute just that part of their taste. Only your version changes.</p>
        <ul>
          {members.filter((m) => m.id !== viewerId).map((m) => (
            <li key={m.id}>
              <button className={`chip ${isMuted(m.id) ? "off" : "on"}`} onClick={() => toggle(m.id)}>{m.name}</button>
              <span className="row" style={{ justifyContent: "flex-end" }}>
                {m.genres.map((g) => (
                  <button key={g} className={`chip ${isMuted(m.id, g) || isMuted(m.id) ? "off" : ""}`} disabled={isMuted(m.id)} onClick={() => toggle(m.id, g)}>
                    {g}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <label className="small muted">
          Songs{" "}
          <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {[20, 30, 50, 75, 100].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        {items && <SaveButton url={`/api/groups/${groupId}/playlist`} items={items} genres={topItemGenres(items)} />}
      </div>
      {items === null ? <p className="muted">Loading...</p> : items.length ? <TrackList items={items} names={names} /> : (
        <p className="muted">No songs yet. Once members have listening history, the shared pool fills up.</p>
      )}
    </>
  );
}
