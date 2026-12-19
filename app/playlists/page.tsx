import Link from "next/link";
import PlaylistLibrary from "@/components/PlaylistLibrary";
import { requireUser } from "@/lib/session";
import { savedPlaylists } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function Playlists() {
  const user = await requireUser("/playlists");
  const lists = savedPlaylists(user.id);
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Your library</div>
          <h1 style={{ marginTop: 8 }}>Playlists you&apos;ve made</h1>
          <p className="muted">Everything you build here or save from a group, in one place.</p>
        </div>
        <Link className="btn" href="/build">New playlist</Link>
      </div>
      <PlaylistLibrary initial={lists} />
    </div>
  );
}
