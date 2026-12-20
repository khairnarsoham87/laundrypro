"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { pushSubscriptions, users, type Role } from "@/db/schema";
import { failure, run } from "@/lib/action";
import type { Result } from "@/lib/result";
import { dropCookie, HOME, isDemo, sessionToken, startSession } from "@/lib/session";
import * as accounts from "@/server/accounts";
import { need, UserError } from "@/server/ctx";
import { readAll } from "@/server/manage";

const str = z.string().max(300);
const address = async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

async function enter(work: () => Promise<{ id: number; role: Role; mustChangePassword: boolean }>): Promise<Result<{ to: string }>> {
  try {
    const user = await work();
    await startSession(user.id);
    return { ok: true, data: { to: user.mustChangePassword ? "/password" : HOME[user.role] } };
  } catch (e) { return failure(e); }
}
export const loginAction = async (v: { phone: string; password: string }) =>
  enter(async () => accounts.login(await getDb(), z.object({ phone: str, password: str }).parse(v)));

export const registerAction = async (v: { name: string; phone: string; email?: string; password: string; referral?: string }) =>
  enter(async () => {
    const db = await getDb();
    await accounts.limit(db, `register:${await address()}`, 20);
    return accounts.register(db, z.object({ name: str, phone: str, email: str.optional(), password: str, referral: str.optional() }).parse(v));
  });

export const setupAction = async (v: { name: string; phone: string; password: string; code?: string }) =>
  enter(async () => {
    const db = await getDb();
    await accounts.limit(db, "setup", 10);
    return accounts.createFirstOwner(db, z.object({ name: str, phone: str, password: str, code: str.optional() }).parse(v));
  });

/** One-tap sample logins. They exist only when the site runs as a demo. */
export const demoAction = async (role: Role) =>
  enter(async () => {
    if (!isDemo()) throw new UserError("Sample logins are switched off.");
    const [u] = await (await getDb()).select().from(users).where(and(eq(users.demo, true), eq(users.role, z.enum(["owner", "customer", "delivery"]).parse(role)), eq(users.active, true))).orderBy(users.id).limit(1);
    return need(u, "The sample data is not ready yet.");
  });

export async function logoutAction() {
  const token = await sessionToken();
  if (token) await accounts.closeSession(await getDb(), token);
  await dropCookie();
  redirect("/");
}
const ALL: Role[] = ["owner", "customer", "delivery"];
export const changePasswordAction = async (v: { current: string; next: string }) =>
  run(ALL, async (c) => accounts.changePassword(c, z.object({ current: str, next: str }).parse(v), await sessionToken()));
export const profileAction = async (v: { name: string; email: string }) => run(ALL, (c) => accounts.updateProfile(c, z.object({ name: str, email: str }).parse(v)));
export const readAllAction = async () => run(ALL, async (c) => { await readAll(c); });

// Only the real push services, so this cannot be used to make the server call other addresses.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const subscription = z.object({
  endpoint: z.url().max(1000).refine((u) => { const x = new URL(u); return x.protocol === "https:" && PUSH_HOSTS.test(x.hostname); }, "This browser's notification service is not supported."),
  p256dh: str, auth: str,
});
export const subscribeAction = async (v: { endpoint: string; p256dh: string; auth: string }) =>
  run(ALL, async (c) => {
    const s = { ...subscription.parse(v), userId: c.actor.id };
    await c.db.insert(pushSubscriptions).values(s).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: s });
  });
export const unsubscribeAction = async (endpoint: string) =>
  run(ALL, async (c) => { await c.db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, str.max(1000).parse(endpoint)), eq(pushSubscriptions.userId, c.actor.id))); });
