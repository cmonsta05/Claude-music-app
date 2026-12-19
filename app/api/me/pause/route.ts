import { withUser, back } from "@/lib/api";
import { setPaused } from "@/lib/data";

export async function POST(req: Request) {
  return withUser(async (u) => {
    const form = await req.formData();
    setPaused(u.id, form.get("paused") === "1");
    return back("/dashboard");
  });
}
