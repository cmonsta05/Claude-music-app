"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import type { PlaylistItem } from "@/lib/matching";
import SaveButton from "./SaveButton";

export default function BridgeView({ friendId, friendName }: { friendId: string; friendName: string }) {
  const [size, setSize] = useState(20);
  const [items, setItems] = useState<PlaylistItem[] | null>(null);
  useEffect(() => {
    fetch(`/api/bridge/${friendId}?size=${size}`).then((r) => r.json()).then((j) => setItems(j.items ?? []));
  }, [friendId, size]);

  const genres = [...new Set(items?.flatMap((i) => i.genres.slice(0, 1)) ?? [])].slice(0, 5);
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <label className="small muted row" style={{ gap: 8 }}>
          Songs
          <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {[10, 20, 30, 50].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        {items && <SaveButton url={`/api/bridge/${friendId}`} items={items} genres={genres} />}
      </div>
      {items === null ? <p className="muted">Building your bridge...</p> : items.length ? (
        <ol className="tracks" style={{ marginTop: 12 }}>
          {items.map((t, k) => (
            <li key={t.key}>
              <div className="thumb">{t.ref.imageUrl && <img src={t.ref.imageUrl} alt="" loading="lazy" />}</div>
              <div className="track-main"><b>{t.ref.title}</b><span>{t.ref.artist}</span></div>
              <span className="meta">{t.genres[0] ?? ""}</span>
              <span className="mixpos" title={k === 0 ? "All you" : k === items.length - 1 ? `All ${friendName}` : "Somewhere in between"}>
                <i style={{ left: `${items.length > 1 ? (k / (items.length - 1)) * 100 : 50}%` }} />
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="muted">Not enough listening between you two yet. Check back once you&apos;ve both synced.</p>}
    </>
  );
}
