import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { groupByInvite, groupForMember } from "@/lib/data";

export default async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await requireUser(`/join/${code}`);
  const group = groupByInvite(code);
  if (!group) return <p className="error">This invite link isn&apos;t valid anymore.</p>;
  if (groupForMember(group.id, user.id)) redirect(`/groups/${group.id}`);
  return (
    <div className="hero page">
      <h1>Join &ldquo;{group.name}&rdquo;?</h1>
      <p className="muted">Your taste chart will be shared with this group, and your listening feeds the group playlist.</p>
      <form action="/api/groups/join" method="post">
        <input type="hidden" name="code" value={code} />
        <button type="submit">Join group</button>
      </form>
    </div>
  );
}
