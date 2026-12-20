import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { addresses, coupons, memberships, orderEvents, orderItems, orders, payments, photos, plans, pointsLedger, reviews, staff, tasks, ticketMessages, tickets, users } from "@/db/schema";
import { today } from "@/lib/dates";

/** Everything about one order. The caller decides who may see it. */
export async function fullOrder(db: DB, id: number) {
  if (!Number.isInteger(id)) return null;
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order) return null;
  const [customer, items, events, trips, money, pics, [review]] = await Promise.all([
    db.select({ id: users.id, name: users.name, phone: users.phone, email: users.email }).from(users).where(eq(users.id, order.customerId)).then((r) => r[0]),
    db.select().from(orderItems).where(eq(orderItems.orderId, id)).orderBy(asc(orderItems.id)),
    db.select({ id: orderEvents.id, status: orderEvents.status, note: orderEvents.note, at: orderEvents.createdAt }).from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.id)),
    db.select({ task: tasks, name: users.name, phone: users.phone, vehicle: staff.vehicle }).from(tasks).innerJoin(users, eq(users.id, tasks.staffId)).leftJoin(staff, eq(staff.userId, tasks.staffId)).where(eq(tasks.orderId, id)).orderBy(desc(tasks.id)),
    db.select().from(payments).where(eq(payments.orderId, id)).orderBy(asc(payments.id)),
    db.select({ id: photos.id, kind: photos.kind }).from(photos).where(eq(photos.orderId, id)).orderBy(asc(photos.id)),
    db.select().from(reviews).where(eq(reviews.orderId, id)),
  ]);
  return { order, customer, items, events, trips, payments: money, photos: pics, review: review ?? null };
}
export type FullOrder = NonNullable<Awaited<ReturnType<typeof fullOrder>>>;

export const myAddresses = (db: DB, userId: number) =>
  db.select().from(addresses).where(and(eq(addresses.userId, userId), eq(addresses.archived, false))).orderBy(desc(addresses.isDefault), asc(addresses.id));

/** Offers a customer can still use. */
export async function liveCoupons(db: DB, userId: number) {
  const day = today();
  const rows = await db.select().from(coupons).where(and(eq(coupons.active, true), sql`${coupons.endsOn} >= ${day}`, or(isNull(coupons.usageLimit), gt(coupons.usageLimit, coupons.used)))).orderBy(asc(coupons.startsOn));
  const past = await db.select({ couponId: orders.couponId }).from(orders).where(and(eq(orders.customerId, userId), sql`${orders.status} <> 'cancelled'`));
  return rows.filter((c) => !(c.firstOrderOnly && past.length) && past.filter((p) => p.couponId === c.id).length < c.perCustomer).map((c) => ({ ...c, open: c.startsOn <= day }));
}
export const myPoints = (db: DB, userId: number) => db.select().from(pointsLedger).where(eq(pointsLedger.userId, userId)).orderBy(desc(pointsLedger.id)).limit(50);
export const myPlans = (db: DB, userId: number) =>
  db.select({ m: memberships, plan: plans }).from(memberships).innerJoin(plans, eq(plans.id, memberships.planId)).where(and(eq(memberships.userId, userId), inArray(memberships.status, ["pending", "active"]))).orderBy(desc(memberships.id));
export const submittedFor = async (db: DB, membershipId: number) =>
  (await db.select({ id: payments.id }).from(payments).where(and(eq(payments.membershipId, membershipId), eq(payments.status, "submitted")))).length > 0;

export async function ticketThread(db: DB, id: number) {
  if (!Number.isInteger(id)) return null;
  const [t] = await db.select({ ticket: tickets, name: users.name, phone: users.phone, role: users.role }).from(tickets).innerJoin(users, eq(users.id, tickets.userId)).where(eq(tickets.id, id));
  if (!t) return null;
  const messages = await db.select({ id: ticketMessages.id, body: ticketMessages.body, at: ticketMessages.createdAt, name: users.name, role: users.role }).from(ticketMessages).innerJoin(users, eq(users.id, ticketMessages.senderId)).where(eq(ticketMessages.ticketId, id)).orderBy(asc(ticketMessages.id));
  return { ...t, messages };
}
export const myTickets = (db: DB, userId: number) => db.select().from(tickets).where(eq(tickets.userId, userId)).orderBy(desc(tickets.updatedAt)).limit(30);
