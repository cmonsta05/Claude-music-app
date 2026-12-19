import PlaylistBuilder from "@/components/PlaylistBuilder";
import { requireUser } from "@/lib/session";
import { availableGenres } from "@/lib/playlists";

export const dynamic = "force-dynamic";

export default async function Build() {
  const user = await requireUser("/build");
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Playlist builder</div>
          <h1 style={{ marginTop: 8 }}>Build a playlist</h1>
          <p className="muted">Songs come from friends whose taste is closest to yours, favoring ones you haven&apos;t heard.</p>
        </div>
      </div>
      <PlaylistBuilder genres={availableGenres(user.id)} />
    </div>
  );
}
