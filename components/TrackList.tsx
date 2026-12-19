/* eslint-disable @next/next/no-img-element */
import type { PlaylistItem } from "@/lib/matching";

export default function TrackList({ items, names }: { items: PlaylistItem[]; names?: Record<string, string> }) {
  return (
    <ol className="tracks">
      {items.map((t) => (
        <li key={t.key}>
          <div className="thumb">{t.ref.imageUrl && <img src={t.ref.imageUrl} alt="" loading="lazy" />}</div>
          <div className="track-main">
            <b>{t.ref.title}</b>
            <span>{t.ref.artist}</span>
          </div>
          <span className="meta">
            {t.from.length ? (names ? t.from.map((id) => names[id] ?? "friend").join(", ") : "similar listeners") : "new pick"}
            {t.forGenre && <span className="tag">{t.forGenre}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
