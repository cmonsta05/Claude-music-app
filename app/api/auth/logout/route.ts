import { endSession } from "@/lib/session";
import { back } from "@/lib/api";

export async function POST() {
  await endSession();
  return back("/");
}
