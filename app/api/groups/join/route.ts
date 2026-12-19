import { withUser, back, fail } from "@/lib/api";
import { groupByInvite, joinGroup, syncListening } from "@/lib/data";

export async function POST(req: Request) {
  return withUser(async (u) => {
    const g = groupByInvite(String((await req.formData()).get("code") ?? ""));
    if (!g) return fail("That invite link isn't valid", 404);
    joinGroup(g.id, u.id);
    await syncListening(u.id).catch(() => {});
    return back(`/groups/${g.id}`);
  });
}
