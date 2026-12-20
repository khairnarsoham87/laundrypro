import { and, asc, desc, eq, gte, inArray, lt, ne, or, sql, type SQL } from "drizzle-orm";
import type { DB } from "@/db";
import { addresses, memberships, orders, payments, plans, reviews, staff, staffLedger, tasks, tickets, users, type OrderStatus } from "@/db/schema";
import { addDays, dayStart, isDay } from "@/lib/dates";
import { OPEN_STATUSES } from "@/lib/status";

const n = sql<number>`count(*)::int`;
/** Typed text goes into LIKE as plain letters, so "%" does not match everything. */
const like = (q: string) => `%${q.trim().slice(0, 60).replace(/[\\%_]/g, "\\$&")}%`;
export const pageNo = (v?: string) => Math.max(1, Math.min(10_000, Math.floor(Number(v)) || 1));

export const listRiders = (db: DB) =>
  db.select({ id: users.id, name: users.name, area: staff.area, available: staff.available, open: sql<number>`(count(${tasks.id}) filter (where ${tasks.status} in ('assigned','accepted','on_way')))::int` })
    .from(users).innerJoin(staff, eq(staff.userId, users.id)).leftJoin(tasks, eq(tasks.staffId, users.id)).where(eq(users.active, true)).groupBy(users.id, staff.userId).orderBy(asc(users.name));

export const GROUPS: Record<string, { label: string; statuses: OrderStatus[] }> = {
  open: { label: "In progress", statuses: OPEN_STATUSES }, new: { label: "Pickup", statuses: ["placed", "pickup_assigned"] }, laundry: { label: "In laundry", statuses: ["picked_up", "processing"] },
  ready: { label: "Ready", statuses: ["ready", "delivery_assigned"] }, out: { label: "Going out", statuses: ["out_for_delivery", "delivered"] }, done: { label: "Completed", statuses: ["completed"] }, cancelled: { label: "Cancelled", statuses: ["cancelled"] },
};
const SORT: Record<string, SQL> = { new: desc(orders.id), old: asc(orders.id), pickup: asc(orders.pickupDate), delivery: asc(orders.deliveryDate), amount: desc(orders.total) };
export type OrderQuery = { group?: string; q?: string; pay?: string; from?: string; to?: string; sort?: string; page?: string; customer?: number };

export async function searchOrders(db: DB, v: OrderQuery, size = 20) {
  const page = pageNo(v.page);
  const group = v.group && v.group in GROUPS ? v.group : v.customer || v.group === "all" ? "all" : "open";
  const q = v.q?.trim();
  const common = and(
    v.customer ? eq(orders.customerId, v.customer) : undefined,
    q ? or(sql`${orders.number} ilike ${like(q)}`, sql`${users.name} ilike ${like(q)}`, sql`${users.phone} like ${like(q.replace(/\s/g, ""))}`, sql`${orders.address}->>'line1' ilike ${like(q)}`, sql`${orders.address}->>'pincode' like ${like(q)}`) : undefined,
    v.pay === "unpaid" ? sql`${orders.total} > ${orders.paid} and ${orders.status} <> 'cancelled'` : v.pay === "paid" ? sql`${orders.paid} >= ${orders.total} and ${orders.status} <> 'cancelled'` : v.pay === "refund" ? sql`(${orders.paid} > ${orders.total} or (${orders.status} = 'cancelled' and ${orders.paid} > 0))` : undefined,
    v.from && isDay(v.from) ? gte(orders.createdAt, dayStart(v.from)) : undefined, v.to && isDay(v.to) ? lt(orders.createdAt, dayStart(addDays(v.to, 1))) : undefined,
  );
  const where = and(common, group === "all" ? undefined : inArray(orders.status, GROUPS[group].statuses));
  const [rows, counts] = await Promise.all([
    db.select({ o: orders, name: users.name, phone: users.phone }).from(orders).innerJoin(users, eq(users.id, orders.customerId)).where(where).orderBy(SORT[v.sort ?? "new"] ?? SORT.new, desc(orders.id)).limit(size).offset((page - 1) * size),
    db.select({ status: orders.status, n }).from(orders).innerJoin(users, eq(users.id, orders.customerId)).where(common).groupBy(orders.status),
  ]);
  const of = (list?: OrderStatus[]) => counts.filter((c) => !list || list.includes(c.status)).reduce((a, c) => a + c.n, 0);
  const total = group === "all" ? of() : of(GROUPS[group].statuses);
  return { rows, total, group, page, pages: Math.ceil(total / size), count: (g: string) => of(GROUPS[g]?.statuses) };
}

export async function listCustomers(db: DB, v: { q?: string; sort?: string; page?: string }, size = 25) {
  const page = pageNo(v.page);
  const q = v.q?.trim();
  const where = and(eq(users.role, "customer"), q ? or(sql`${users.name} ilike ${like(q)}`, sql`${users.phone} like ${like(q.replace(/\s/g, ""))}`, sql`${users.email} ilike ${like(q)}`) : undefined);
  const spent = sql<number>`coalesce(sum(${orders.paid}), 0)::bigint`.mapWith(Number);
  const last = sql<string | null>`max(${orders.createdAt})`;
  const count = sql<number>`(count(${orders.id}) filter (where ${orders.status} <> 'cancelled'))::int`;
  const [rows, [total]] = await Promise.all([
    db.select({ id: users.id, name: users.name, phone: users.phone, points: users.points, active: users.active, createdAt: users.createdAt, orders: count, spent, last }).from(users).leftJoin(orders, eq(orders.customerId, users.id)).where(where).groupBy(users.id)
      .orderBy(v.sort === "spent" ? sql`${spent} desc` : v.sort === "orders" ? sql`${count} desc` : v.sort === "name" ? asc(users.name) : sql`${last} desc nulls last`, asc(users.id)).limit(size).offset((page - 1) * size),
    db.select({ n }).from(users).where(where),
  ]);
  return { rows: rows.map((r) => ({ ...r, last: r.last ? new Date(r.last) : null })), total: total.n, page, pages: Math.ceil(total.n / size) };
}

export async function oneCustomer(db: DB, id: number) {
  if (!Number.isInteger(id)) return null;
  const [user] = await db.select().from(users).where(and(eq(users.id, id), eq(users.role, "customer")));
  if (!user) return null;
  const [places, [sum], stars, member] = await Promise.all([
    db.select().from(addresses).where(and(eq(addresses.userId, id), eq(addresses.archived, false))).orderBy(desc(addresses.isDefault)),
    db.select({ orders: n, spent: sql<number>`coalesce(sum(${orders.paid}), 0)::bigint`.mapWith(Number), due: sql<number>`coalesce(sum(greatest(${orders.total} - ${orders.paid}, 0)), 0)::bigint`.mapWith(Number) }).from(orders).where(and(eq(orders.customerId, id), ne(orders.status, "cancelled"))),
    db.select({ avg: sql<number | null>`avg(${reviews.rating})::float`, n }).from(reviews).where(eq(reviews.customerId, id)),
    db.select({ name: plans.name, endsAt: memberships.endsAt }).from(memberships).innerJoin(plans, eq(plans.id, memberships.planId)).where(and(eq(memberships.userId, id), eq(memberships.status, "active"), sql`${memberships.endsAt} > now()`)).orderBy(desc(memberships.endsAt)).limit(1),
  ]);
  return { user, places, ...sum, rating: stars[0], member: member[0] ?? null };
}

const payRow = { p: payments, customer: users.name, number: orders.number, plan: plans.name };
const payFrom = (db: DB) => db.select(payRow).from(payments).innerJoin(users, eq(users.id, payments.customerId)).leftJoin(orders, eq(orders.id, payments.orderId)).leftJoin(memberships, eq(memberships.id, payments.membershipId)).leftJoin(plans, eq(plans.id, memberships.planId));
export type PayRow = Awaited<ReturnType<typeof toCheck>>[number];
export const toCheck = (db: DB) => payFrom(db).where(eq(payments.status, "submitted")).orderBy(asc(payments.id));

export async function listPayments(db: DB, v: { q?: string; method?: string; kind?: string; from?: string; to?: string; page?: string }, size = 25) {
  const page = pageNo(v.page);
  const q = v.q?.trim();
  const where = and(
    v.kind === "refund" ? eq(payments.kind, "refund") : v.kind === "rejected" ? eq(payments.status, "rejected") : v.kind === "payment" ? and(eq(payments.kind, "payment"), eq(payments.status, "verified")) : undefined,
    v.method === "cash" || v.method === "upi" || v.method === "online" ? eq(payments.method, v.method) : undefined,
    v.from && isDay(v.from) ? gte(payments.createdAt, dayStart(v.from)) : undefined, v.to && isDay(v.to) ? lt(payments.createdAt, dayStart(addDays(v.to, 1))) : undefined,
    q ? or(sql`${payments.reference} ilike ${like(q)}`, sql`${users.name} ilike ${like(q)}`, sql`${orders.number} ilike ${like(q)}`) : undefined,
  );
  const [rows, [sum]] = await Promise.all([
    payFrom(db).where(where).orderBy(desc(payments.createdAt), desc(payments.id)).limit(size).offset((page - 1) * size),
    db.select({ n, net: sql<number>`coalesce(sum(case when ${payments.status} <> 'verified' then 0 when ${payments.kind} = 'refund' then -${payments.amount} else ${payments.amount} end), 0)::bigint`.mapWith(Number) }).from(payments).innerJoin(users, eq(users.id, payments.customerId)).leftJoin(orders, eq(orders.id, payments.orderId)).where(where),
  ]);
  return { rows, total: sum.n, net: sum.net, page, pages: Math.ceil(sum.n / size) };
}
export const planRequests = (db: DB) =>
  db.select({ id: memberships.id, at: memberships.createdAt, userId: users.id, name: users.name, phone: users.phone, plan: plans.name, price: plans.price }).from(memberships).innerJoin(users, eq(users.id, memberships.userId)).innerJoin(plans, eq(plans.id, memberships.planId)).where(eq(memberships.status, "pending")).orderBy(asc(memberships.id));
export const refundsDue = (db: DB) =>
  db.select({ o: orders, name: users.name }).from(orders).innerJoin(users, eq(users.id, orders.customerId)).where(sql`${orders.paid} > ${orders.total} or (${orders.status} = 'cancelled' and ${orders.paid} > 0)`).orderBy(asc(orders.id)).limit(50);

export async function oneRider(db: DB, id: number) {
  if (!Number.isInteger(id)) return null;
  const [row] = await db.select({ user: users, staff }).from(users).innerJoin(staff, eq(staff.userId, users.id)).where(and(eq(users.id, id), eq(users.role, "delivery")));
  return row ?? null;
}
export const riderTrips = (db: DB, staffId: number, size: number, offset = 0, open?: boolean) =>
  db.select({ t: tasks, number: orders.number, orderId: orders.id, address: orders.address, express: orders.express, pickupDate: orders.pickupDate, pickupSlot: orders.pickupSlot, deliveryDate: orders.deliveryDate, deliverySlot: orders.deliverySlot, customer: users.name, phone: users.phone }).from(tasks).innerJoin(orders, eq(orders.id, tasks.orderId)).innerJoin(users, eq(users.id, orders.customerId))
    .where(and(eq(tasks.staffId, staffId), open === undefined ? undefined : open ? inArray(tasks.status, ["assigned", "accepted", "on_way"]) : inArray(tasks.status, ["done", "rejected"]))).orderBy(desc(tasks.id)).limit(size).offset(offset);
export const riderLedger = (db: DB, staffId: number, size = 20) => db.select().from(staffLedger).where(eq(staffLedger.staffId, staffId)).orderBy(desc(staffLedger.id)).limit(size);

export async function listTickets(db: DB, status?: string) {
  return db.select({ t: tickets, name: users.name, role: users.role }).from(tickets).innerJoin(users, eq(users.id, tickets.userId))
    .where(status === "closed" ? eq(tickets.status, "closed") : status === "answered" ? eq(tickets.status, "answered") : eq(tickets.status, "open")).orderBy(desc(tickets.updatedAt)).limit(60);
}
