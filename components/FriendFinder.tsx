"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PersonCard } from "@/lib/data";
import Avatar from "./Avatar";

function MatchBadge({ value }: { value: number }) {
  return (
    <span className="match" title="How much your taste overlaps">
      <span className="match-bar"><i style={{ width: `${value}%` }} /></span>
      {value}% match
    </span>
  );
}

function PersonRow({ p, onToggle }: { p: PersonCard; onToggle?: (p: PersonCard) => void }) {
  return (
    <li className="person">
      <Avatar name={p.name} src={p.imageUrl} size={38} />
      <div className="track-main">
        <b>{p.name}</b>
        <span><span className={`service s-${p.service.toLowerCase().replace(/\s+/g, "-")}`}>{p.service}</span></span>
      </div>
      <MatchBadge value={p.match} />
      {p.isFriend && <Link className="btn ghost small-btn" href={`/bridge/${p.id}`}>Bridge</Link>}
      {onToggle && (
        <button className={`small-btn ${p.isFriend ? "ghost" : ""}`} onClick={() => onToggle(p)}>
          {p.isFriend ? "Remove" : "Add"}
        </button>
      )}
    </li>
  );
}

/** Search for people on the app by name or phone number, and list your friends with taste matches. */
export default function FriendFinder({ friends }: { friends: PersonCard[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PersonCard[] | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return setResults(null);
    const t = setTimeout(async () => {
      const res = await fetch(`/api/people?q=${encodeURIComponent(q)}`);
      if (res.ok) setResults((await res.json()).people);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function toggle(p: PersonCard) {
    await fetch("/api/friends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: p.id, remove: p.isFriend }) });
    setResults((r) => r?.map((x) => (x.id === p.id ? { ...x, isFriend: !x.isFriend } : x)) ?? null);
    router.refresh();
  }

  return (
    <>
      <input type="search" placeholder="Find people by name or phone number" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} />
      {results && (
        <ul className="people" style={{ marginTop: 8 }}>
          {results.length ? results.map((p) => <PersonRow key={p.id} p={p} onToggle={toggle} />) : (
            <li className="muted small" style={{ padding: "10px 4px" }}>No one found. They may need to sign up first, or add their number in Settings.</li>
          )}
        </ul>
      )}
      <div className="panel-head" style={{ marginTop: 22, marginBottom: 6 }}>
        <h3>Your friends</h3><span className="muted small">Best match first</span>
      </div>
      {friends.length ? (
        <ul className="people">{friends.map((p) => <PersonRow key={p.id} p={p} onToggle={toggle} />)}</ul>
      ) : (
        <p className="muted small">Search above, or join a group. Everyone in your groups shows up here too.</p>
      )}
    </>
  );
}
