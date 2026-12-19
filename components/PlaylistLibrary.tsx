"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useMemo, useState } from "react";
import type { SavedPlaylist } from "@/lib/data";
import { colorFor } from "@/lib/colors";
import { formatDate } from "@/lib/format";
import { icons } from "./Icons";

type Kind = "all" | "solo" | "group";
type Sort = "newest" | "oldest" | "longest" | "name";

function Cover({ p }: { p: SavedPlaylist }) {
  const [a, b] = [colorFor(p.genres[0] ?? p.name), colorFor(p.genres[1] ?? p.name + "x")];
  const imgs = p.images;
  return (
    <div className={`cover ${imgs.length > 0 && imgs.length < 4 ? "single" : ""}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
      {imgs.length >= 4 ? imgs.slice(0, 4).map((src) => <img key={src} src={src} alt="" loading="lazy" />)
        : imgs.length ? <img src={imgs[0]} alt="" loading="lazy" />
        : <div className="art">{p.name.slice(0, 1).toUpperCase()}</div>}
      <span className="badge">{p.kind === "group" ? "Group" : "Solo"}</span>
      <a className="btn play" href={p.url} target="_blank" rel="noreferrer" aria-label={`Open ${p.name}`}>
        <span style={{ width: 20, height: 20, display: "block" }}>{icons.play}</span>
      </a>
    </div>
  );
}

/** Saved playlists with search, solo/group filter, genre filter and sorting. */
export default function PlaylistLibrary({ initial }: { initial: SavedPlaylist[] }) {
  const [lists, setLists] = useState(initial);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [genre, setGenre] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("newest");

  const genres = useMemo(() => {
    const c = new Map<string, number>();
    for (const p of lists) for (const g of p.genres) c.set(g, (c.get(g) ?? 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([g]) => g);
  }, [lists]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = lists.filter(
      (p) =>
        (kind === "all" || p.kind === kind) &&
        (!genre || p.genres.includes(genre)) &&
        (!needle || p.name.toLowerCase().includes(needle) || p.genres.some((g) => g.includes(needle)) || p.groupName?.toLowerCase().includes(needle)),
    );
    const by: Record<Sort, (a: SavedPlaylist, b: SavedPlaylist) => number> = {
      newest: (a, b) => b.createdAt - a.createdAt,
      oldest: (a, b) => a.createdAt - b.createdAt,
      longest: (a, b) => b.trackCount - a.trackCount,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return out.sort(by[sort]);
  }, [lists, q, kind, genre, sort]);

  async function remove(id: string) {
    const res = await fetch(`/api/playlists/${id}`, { method: "DELETE" });
    if (res.ok) setLists((l) => l.filter((p) => p.id !== id));
  }

  if (!lists.length) {
    return (
      <div className="panel empty">
        <div className="big">♫</div>
        <h2>No playlists yet</h2>
        <p className="muted">Build one from your genres, or save your version of a group playlist. It&apos;ll show up here.</p>
        <Link className="btn" href="/build" style={{ marginTop: 10 }}>Build your first playlist</Link>
      </div>
    );
  }

  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search by name, genre or group" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="segmented">
          {(["all", "solo", "group"] as Kind[]).map((k) => (
            <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
              {k === "all" ? "All" : k === "solo" ? "Solo" : "Group"}
            </button>
          ))}
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="longest">Most songs</option>
          <option value="name">Name A to Z</option>
        </select>
      </div>
      {genres.length > 0 && (
        <div className="row">
          <button className={`chip ${!genre ? "on" : ""}`} onClick={() => setGenre(null)}>All genres</button>
          {genres.map((g) => (
            <button key={g} className={`chip ${genre === g ? "on" : ""}`} onClick={() => setGenre(genre === g ? null : g)}>{g}</button>
          ))}
        </div>
      )}
      {shown.length ? (
        <div className="cards">
          {shown.map((p, i) => (
            <article className="card reveal" key={p.id} style={{ "--i": i } as React.CSSProperties}>
              <Cover p={p} />
              <div className="card-body">
                <h3 title={p.name}>{p.name}</h3>
                <div className="meta">
                  {p.trackCount} songs · {formatDate(p.createdAt)}
                  {p.groupName && <> · <Link href={`/groups/${p.groupId}`}>{p.groupName}</Link></>}
                </div>
                <div className="tags">{p.genres.slice(0, 3).map((g) => <span className="tag" key={g}>{g}</span>)}</div>
                <div className="card-actions">
                  <a href={p.url} target="_blank" rel="noreferrer" className="small">Open in Spotify</a>
                  <button className="linkish" onClick={() => remove(p.id)}>Remove</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted" style={{ marginTop: 24 }}>No playlists match those filters.</p>
      )}
    </>
  );
}
