import { and, eq, inArray, lt, or, sql } from "drizzle-orm";
import { loginAttempts, memberships, orders, sessions } from "@/db/schema";
import { addDays, dayStart, fmtDate, today } from "@/lib/dates";
import { notify, owners, tx, type Ctx } from "./ctx";

/** Runs once each morning: clears old logins, ends finished plans, and tells people what needs attention. */
export async function dailyJob(ctx: Ctx) {
  return tx(ctx, async (c) => {
    const now = new Date(), day = today();
    await c.db.delete(sessions).where(lt(sessions.expiresAt, now));
    await c.db.delete(loginAttempts).where(lt(loginAttempts.resetAt, now));
    const ended = await c.db.update(memberships).set({ status: "ended" }).where(and(eq(memberships.status, "active"), lt(memberships.endsAt, now))).returning();
    await notify(c, ended.map((m) => m.userId), { title: "Your plan has ended", body: "Join again to keep your discount.", url: "/app/plans" });
    const soon = await c.db.select().from(memberships).where(and(eq(memberships.status, "active"), sql`${memberships.endsAt} >= ${dayStart(addDays(day, 3)).toISOString()}::timestamptz`, sql`${memberships.endsAt} < ${dayStart(addDays(day, 4)).toISOString()}::timestamptz`));
    for (const m of soon) await notify(c, m.userId, { title: "Your plan ends soon", body: `Last day ${fmtDate(m.endsAt!)}.`, url: "/app/plans" });
    const [late] = await c.db.select({ n: sql<number>`count(*)::int` }).from(orders).where(or(
      and(inArray(orders.status, ["placed", "pickup_assigned"]), lt(orders.pickupDate, day)),
      and(inArray(orders.status, ["picked_up", "processing", "ready", "delivery_assigned", "out_for_delivery"]), lt(orders.deliveryDate, day)),
    ));
    if (late.n) await notify(c, await owners(c), { title: late.n === 1 ? "1 order is late" : `${late.n} orders are late`, body: "Open them and arrange the next step.", url: "/owner/orders?sort=delivery" });
    return { ended: ended.length, endingSoon: soon.length, late: late.n };
  });
}
