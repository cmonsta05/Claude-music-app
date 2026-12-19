import { withUser, back } from "@/lib/api";
import { setPhone } from "@/lib/data";

export async function POST(req: Request) {
  return withUser(async (u) => {
    setPhone(u.id, String((await req.formData()).get("phone") ?? ""));
    return back("/settings?saved=1");
  });
}
