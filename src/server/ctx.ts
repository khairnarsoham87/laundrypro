import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { activity, counters, notifications, orderEvents, orders, users, type OrderStatus, type Role } from "@/db/schema";
import { sql } from "drizzle-orm";

export type Actor = { id: number; name: string; role: Role };
export type Push = { userId: number; title: string; body: string; url: string };
/** Everything a business function needs. `outbox` is sent to phones only after the change is saved. */
export type Ctx = { db: DB; actor: Actor; outbox: Push[] };

/** A problem the person can fix. The message is shown to them as it is. */
export class UserError extends Error {}
export const NOT_FOUND = "This could not be found. It may have been removed.";

export function need<T>(value: T | null | undefined, message = NOT_FOUND): T {
  if (value === null || value === undefined) throw new UserError(message);
  return value;
}
export function allow(ctx: Ctx, ...roles: Role[]) {
  if (!roles.includes(ctx.actor.role)) throw new UserError("Your login does not allow this.");
}

/** Runs in one database transaction. Notifications are dropped if it fails. */
export async function tx<T>(ctx: Ctx, fn: (c: Ctx) => Promise<T>): Promise<T> {
  const box: Push[] = [];
  const out = await ctx.db.transaction((db) => fn({ ...ctx, db: db as DB, outbox: box }));
  ctx.outbox.push(...box);
  return out;
}

export async function notify(ctx: Ctx, userIds: number | number[], msg: { title: string; body: string; url: string }) {
  const ids = [...new Set([userIds].flat())];
  if (!ids.length) return;
  await ctx.db.insert(notifications).values(ids.map((userId) => ({ userId, ...msg })));
  ctx.outbox.push(...ids.map((userId) => ({ userId, ...msg })));
}
export async function owners(ctx: Ctx) {
  const rows = await ctx.db.select({ id: users.id }).from(users).where(and(eq(users.role, "owner"), eq(users.active, true)));
  return rows.map((r) => r.id);
}
export async function log(ctx: Ctx, action: string, detail = "", url?: string) {
  await ctx.db.insert(activity).values({ actorId: ctx.actor.id || null, actorName: ctx.actor.name, action, detail, url });
}
export async function event(ctx: Ctx, orderId: number, note: string, status?: OrderStatus) {
  await ctx.db.insert(orderEvents).values({ orderId, note, status, actorId: ctx.actor.id || null });
}
/** Reads the order and holds it until the transaction ends, so two people cannot change it at the same time. */
export async function lockOrder(ctx: Ctx, orderId: number) {
  const [row] = await ctx.db.select().from(orders).where(eq(orders.id, orderId)).for("update");
  return need(row);
}
export async function nextNumber(ctx: Ctx, name: string, scope: string) {
  const [row] = await ctx.db.insert(counters).values({ name, scope, value: 1 })
    .onConflictDoUpdate({ target: [counters.name, counters.scope], set: { value: sql`${counters.value} + 1` } })
    .returning({ value: counters.value });
  return row.value;
}
