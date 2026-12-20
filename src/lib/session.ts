import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import type { Role } from "@/db/schema";
import { asActor, openSession, readSession } from "@/server/accounts";
import { getSettings } from "@/server/settings";

const COOKIE = "laundry_session";
export const HOME: Record<Role, string> = { owner: "/owner", customer: "/app", delivery: "/rider" };
export const isDemo = () => process.env.DEMO_MODE === "1";

export const sessionToken = async () => (await cookies()).get(COOKIE)?.value;

/** Who is logged in. Asked once for each page load. */
export const currentUser = cache(async () => {
  const token = await sessionToken();
  return token ? readSession(await getDb(), token) : null;
});
export const loadSettings = cache(async () => getSettings(await getDb()));

/** Every page of a panel calls this first. `here` brings the person back to the same page after logging in. */
export async function page(role: Role, here?: string) {
  const user = await currentUser();
  if (!user) redirect(here ? `/login?next=${encodeURIComponent(here)}` : "/login");
  if (user.role !== role) redirect(HOME[user.role]);
  if (user.mustChangePassword) redirect("/password");
  const db = await getDb();
  return { user, db, ctx: { db, actor: asActor(user), outbox: [] }, settings: await loadSettings() };
}

export async function startSession(userId: number) {
  const s = await openSession(await getDb(), userId);
  (await cookies()).set(COOKIE, s.token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.ALLOW_HTTP, path: "/", expires: s.expiresAt });
}
export const dropCookie = async () => (await cookies()).delete(COOKIE);
