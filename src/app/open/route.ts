import { redirect } from "next/navigation";
import { currentUser, HOME } from "@/lib/session";

/** The installed app starts here and goes straight to the right panel. */
export async function GET() {
  const user = await currentUser();
  redirect(user ? HOME[user.role] : "/");
}
