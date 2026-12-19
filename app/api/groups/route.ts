import { withUser, back } from "@/lib/api";
import { createGroup } from "@/lib/data";

export async function POST(req: Request) {
  return withUser(async (u) => {
    const name = String((await req.formData()).get("name") ?? "").trim().slice(0, 60) || "My group";
    return back(`/groups/${createGroup(u.id, name)}`);
  });
}
