import { notFound } from "next/navigation";
import GroupCompare from "@/components/GroupCompare";
import GroupPlaylist from "@/components/GroupPlaylist";
import CopyInvite from "@/components/CopyInvite";
import { requireUser } from "@/lib/session";
import { getMutes, getProfile, groupForMember, providerNames, syncListening } from "@/lib/data";
import { topGenres } from "@/lib/taste";
import { appUrl } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/groups/${id}`);
  await syncListening(user.id).catch(() => {});
  const g = groupForMember(id, user.id);
  if (!g) notFound();

  const members = g.members.map((m) => {
    const top = topGenres(getProfile(m.id), 30);
    return {
      id: m.id,
      name: m.id === user.id ? `${m.display_name} (you)` : m.display_name,
      provider: providerNames[m.provider] ?? m.provider,
      profile: Object.fromEntries(top.map((t) => [t.genre, t.score])),
      genres: top.slice(0, 6).map((t) => t.genre),
    };
  });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Group</div>
          <h1 style={{ marginTop: 8 }}>{g.group.name}</h1>
          <p className="muted small">{members.map((m) => `${m.name} on ${m.provider}`).join(" · ")}</p>
        </div>
        <form action={`/api/groups/${id}/leave`} method="post">
          <button className="ghost" type="submit">Leave group</button>
        </form>
      </div>
      <section className="panel reveal" style={{ marginBottom: 20 }}>
        <div className="panel-head">
          <h2>Invite friends</h2>
          <span className="muted small">Anyone with the link can join</span>
        </div>
        <CopyInvite url={`${appUrl()}/join/${g.group.invite_code}`} />
      </section>
      <div className="grid-2" style={{ alignItems: "start" }}>
        <section className="panel chart-stage reveal" style={{ "--i": 1 } as React.CSSProperties}>
          <div className="panel-head"><h2>Compare taste</h2><span className="muted small">Tap a name to hide it</span></div>
          <GroupCompare members={members} />
        </section>
        <section className="panel reveal" style={{ "--i": 2 } as React.CSSProperties}>
          <div className="panel-head"><h2>Your version of the group playlist</h2></div>
          <GroupPlaylist groupId={id} viewerId={user.id} members={members} initialMutes={getMutes(id, user.id)} />
        </section>
      </div>
    </div>
  );
}
