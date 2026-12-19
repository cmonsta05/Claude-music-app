import Link from "next/link";
import Avatar from "@/components/Avatar";
import { requireUser } from "@/lib/session";
import { friendCards, groupForMember, groupsFor } from "@/lib/data";
import FriendFinder from "@/components/FriendFinder";

export const dynamic = "force-dynamic";

export default async function Groups() {
  const user = await requireUser("/groups");
  const groups = groupsFor(user.id).map((g) => ({ ...g, members: groupForMember(g.id, user.id)?.members ?? [] }));
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Friends</div>
          <h1 style={{ marginTop: 8 }}>Friends &amp; groups</h1>
          <p className="muted">See who matches your taste, bridge your music to theirs, and build group playlists tuned for each of you.</p>
        </div>
      </div>
      <div className="live-grid" style={{ alignItems: "start" }}>
        <section className="panel reveal">
          <div className="panel-head"><h2>Friends</h2></div>
          <FriendFinder friends={friendCards(user.id)} />
        </section>
        <div className="stack" style={{ gap: 20 }}>
        <section className="panel reveal" style={{ "--i": 1 } as React.CSSProperties}>
          <div className="panel-head"><h2>Groups</h2><span className="muted small">{groups.length}</span></div>
          {groups.length ? (
            <div className="stack">
              {groups.map((g) => (
                <Link key={g.id} href={`/groups/${g.id}`} className="group-card">
                  <div className="avatars">
                    {g.members.slice(0, 5).map((m) => <Avatar key={m.id} name={m.display_name} src={m.image_url} />)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3>{g.name}</h3>
                    <span className="muted small">{g.members.length} {g.members.length === 1 ? "member" : "members"}</span>
                  </div>
                  <span className="muted">→</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="muted">No groups yet. Make one, then drop the invite link in your group chat.</p>
          )}
        </section>
        <section className="panel reveal" style={{ "--i": 2 } as React.CSSProperties}>
          <div className="panel-head"><h2>Start a group</h2></div>
          <form action="/api/groups" method="post" className="stack">
            <input type="text" name="name" placeholder="Group name, e.g. Dayton crew" maxLength={60} required />
            <button type="submit">Create group</button>
          </form>
          <p className="muted small" style={{ marginTop: 14 }}>
            Got an invite link from a friend? Just open it and you&apos;ll join their group.
          </p>
        </section>
        </div>
      </div>
    </div>
  );
}
