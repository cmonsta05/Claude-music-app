import type { PlaylistItem } from "@/lib/matching";

export default function TrackList({ items, names }: { items: PlaylistItem[]; names?: Record<string, string> }) {
  return (
    <ol className="tracks">
      {items.map((t) => (
        <li key={t.key}>
          <span>
            {t.ref.title} <span className="muted">· {t.ref.artist}</span>
          </span>
          <span className="meta">
            {t.from.length ? (names ? t.from.map((id) => names[id] ?? "friend").join(", ") : "from similar listeners") : "new pick"}
            {t.forGenre ? ` · ${t.forGenre}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
