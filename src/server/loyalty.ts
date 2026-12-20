import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { memberships, orders, plans, pointsLedger, users } from "@/db/schema";
import { allow, log, need, notify, owners, tx, UserError, type Ctx } from "./ctx";
import { getSettings } from "./settings";

export async function addPoints(ctx: Ctx, userId: number, delta: number, reason: string, orderId?: number) {
  if (delta === 0) return;
  const [row] = await ctx.db.update(users).set({ points: sql`${users.points} + ${delta}` })
    .where(and(eq(users.id, userId), sql`${users.points} + ${delta} >= 0`)).returning({ id: users.id });
  need(row, "There are not enough reward points. Choose fewer points and try again.");
  await ctx.db.insert(pointsLedger).values({ userId, delta, reason, orderId });
}

export async function activePlan(db: DB, userId: number) {
  const [row] = await db.select({ membership: memberships, plan: plans }).from(memberships).innerJoin(plans, eq(plans.id, memberships.planId))
    .where(and(eq(memberships.userId, userId), eq(memberships.status, "active"), gt(memberships.endsAt, new Date())))
    .orderBy(desc(memberships.endsAt)).limit(1);
  return row ?? null;
}

/** Called once, when an order is finished and paid. */
export async function rewardOrder(ctx: Ctx, order: typeof orders.$inferSelect) {
  const s = await getSettings(ctx.db);
  const member = await activePlan(ctx.db, order.customerId);
  const earned = Math.floor(order.total / 10_000) * s.pointsPer100 * (member?.plan.pointsTimes ?? 1);
  await addPoints(ctx, order.customerId, earned, `Earned on ${order.number}`, order.id);
  await ctx.db.update(orders).set({ pointsEarned: earned }).where(eq(orders.id, order.id));

  const [{ n }] = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(orders)
    .where(and(eq(orders.customerId, order.customerId), eq(orders.status, "completed")));
  const [me] = await ctx.db.select().from(users).where(eq(users.id, order.customerId));
  if (n === 1 && me.referredBy && s.referralPoints > 0) {
    await addPoints(ctx, me.id, s.referralPoints, "Welcome reward for joining through a friend");
    await addPoints(ctx, me.referredBy, s.referralPoints, `${me.name.split(" ")[0]} finished a first order`);
    await notify(ctx, me.referredBy, { title: `You earned ${s.referralPoints} points`, body: "A friend you invited finished their first order.", url: "/app/rewards" });
  }
  return earned;
}

export async function joinPlan(ctx: Ctx, planId: number) {
  allow(ctx, "customer");
  return tx(ctx, async (c) => {
    const [plan] = await c.db.select().from(plans).where(and(eq(plans.id, planId), eq(plans.active, true)));
    need(plan, "This plan is no longer offered.");
    // One waiting request at a time: holding the customer's row stops a double tap.
    await c.db.select({ id: users.id }).from(users).where(eq(users.id, c.actor.id)).for("update");
    const [waiting] = await c.db.select().from(memberships).where(and(eq(memberships.userId, c.actor.id), eq(memberships.status, "pending")));
    if (waiting) throw new UserError("You already asked for a plan. Pay for it, or cancel that request first.");
    const [m] = await c.db.insert(memberships).values({ userId: c.actor.id, planId }).returning();
    await notify(c, await owners(c), { title: "New membership request", body: `${c.actor.name} chose ${plan.name}.`, url: "/owner/payments" });
    return m.id;
  });
}
export async function cancelPlanRequest(ctx: Ctx, id: number) {
  await ctx.db.update(memberships).set({ status: "rejected" }).where(and(eq(memberships.id, id), eq(memberships.userId, ctx.actor.id), eq(memberships.status, "pending")));
}
/** A renewal starts when the current plan ends, so no paid day is lost. */
export async function startMembership(ctx: Ctx, id: number) {
  const [row] = await ctx.db.select({ m: memberships, plan: plans }).from(memberships).innerJoin(plans, eq(plans.id, memberships.planId)).where(eq(memberships.id, id));
  need(row);
  if (row.m.status !== "pending") return;
  const current = await activePlan(ctx.db, row.m.userId);
  const startsAt = current?.membership.endsAt ?? new Date();
  await ctx.db.update(memberships).set({ status: "active", startsAt, endsAt: new Date(startsAt.getTime() + row.plan.days * 86_400_000) }).where(eq(memberships.id, id));
  await notify(ctx, row.m.userId, { title: `${row.plan.name} is active`, body: `Your plan runs for ${row.plan.days} days.`, url: "/app/plans" });
  await log(ctx, "Started a membership", row.plan.name, `/owner/customers/${row.m.userId}`);
}
