import { notFound } from "next/navigation";
import Avatar from "@/components/Avatar";
import BridgeView from "@/components/BridgeView";
import { requireUser } from "@/lib/session";
import { friendIds, getProfile } from "@/lib/data";
import { tasteMatch, topGenres } from "@/lib/taste";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Bridge({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/bridge/${id}`);
  if (!friendIds(user.id).includes(id)) notFound();
  const friend = db().prepare("SELECT id, display_name, image_url FROM users WHERE id = ?").get(id) as { id: string; display_name: string; image_url: string | null };
  const mine = getProfile(user.id), theirs = getProfile(id);
  const top = (p: typeof mine) => topGenres(p, 3).map((g) => g.genre).join(", ") || "still mapping";
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Bridge playlist</div>
          <h1 style={{ marginTop: 8 }}>From you to {friend.display_name}</h1>
          <p className="muted">Starts in your taste and moves song by song into theirs. Good for a road trip, or for getting into each other&apos;s music.</p>
        </div>
      </div>
      <section className="panel reveal" style={{ marginBottom: 20 }}>
        <div className="bridge-head">
          <Avatar name={user.display_name} src={user.image_url} size={44} />
          <div><b>You</b><div className="muted small">{top(mine)}</div></div>
          <div className="bridge-line" />
          <span className="match">{tasteMatch(mine, theirs)}% match</span>
          <div className="bridge-line" />
          <div style={{ textAlign: "right" }}><b>{friend.display_name}</b><div className="muted small">{top(theirs)}</div></div>
          <Avatar name={friend.display_name} src={friend.image_url} size={44} />
        </div>
      </section>
      <section className="panel reveal" style={{ "--i": 1 } as React.CSSProperties}>
        <BridgeView friendId={id} friendName={friend.display_name} />
      </section>
    </div>
  );
}
