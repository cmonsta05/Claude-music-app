import { withUser, back } from "@/lib/api";
import { leaveGroup } from "@/lib/data";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return withUser(async (u) => {
    leaveGroup((await ctx.params).id, u.id);
    return back("/dashboard");
  });
}
