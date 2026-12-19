import { withUser, back } from "@/lib/api";
import { syncListening } from "@/lib/data";

export async function POST() {
  return withUser(async (u) => {
    await syncListening(u.id, true);
    return back("/dashboard");
  });
}
