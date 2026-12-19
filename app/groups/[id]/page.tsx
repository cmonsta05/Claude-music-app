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
    <>
      <h1>{g.group.name}</h1>
      <p className="muted small">{members.map((m) => `${m.name} on ${m.provider}`).join(" · ")}</p>
      <section className="panel">
        <h2>Invite friends</h2>
        <p className="muted small">Drop this link in your group chat. Anyone with it can join.</p>
        <CopyInvite url={`${appUrl()}/join/${g.group.invite_code}`} />
      </section>
      <div className="grid">
        <section className="panel">
          <h2>Compare taste</h2>
          <GroupCompare members={members} />
        </section>
        <section className="panel">
          <h2>Your version of the group playlist</h2>
          <GroupPlaylist groupId={id} viewerId={user.id} members={members} initialMutes={getMutes(id, user.id)} />
        </section>
      </div>
      <form action={`/api/groups/${id}/leave`} method="post" style={{ marginTop: 24 }}>
        <button className="ghost" type="submit">Leave group</button>
      </form>
    </>
  );
}
