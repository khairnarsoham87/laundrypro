import { and, desc, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm";
import type { DB } from "@/db";
import { expenses, memberships, orderItems, orders, payments, reviews, staff, staffLedger, tasks, users, type OrderStatus } from "@/db/schema";
import { addDays, dayStart, today } from "@/lib/dates";
import { OPEN_STATUSES } from "@/lib/status";

const indiaDay = (col: SQL | typeof orders.createdAt | typeof payments.createdAt) => sql<string>`to_char(${col} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
const net = sql<number>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amount} else ${payments.amount} end), 0)::bigint`.mapWith(Number);
const count = sql<number>`count(*)::int`;

export type Range = { from: string; to: string };
/** A date range from the address bar, always valid and never longer than two years. */
export function readRange(v: { from?: string; to?: string }, days = 30): Range {
  const ok = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : undefined);
  const to = ok(v.to) ?? today();
  let from = ok(v.from) ?? addDays(to, -(days - 1));
  if (from > to) from = to;
  if (from < addDays(to, -730)) from = addDays(to, -730);
  return { from, to };
}
const within = (col: typeof orders.createdAt | typeof payments.createdAt, r: Range) => and(gte(col, dayStart(r.from)), lt(col, dayStart(addDays(r.to, 1))));
const verified = (r: Range) => and(eq(payments.status, "verified"), within(payments.createdAt, r));

async function sums(db: DB, r: Range) {
  const [[money], [placed], [spent]] = await Promise.all([
    db.select({ net }).from(payments).where(verified(r)),
    db.select({ n: count, completed: sql<number>`(count(*) filter (where ${orders.status} = 'completed'))::int`, cancelled: sql<number>`(count(*) filter (where ${orders.status} = 'cancelled'))::int` }).from(orders).where(within(orders.createdAt, r)),
    db.select({ sum: sql<number>`coalesce(sum(${expenses.amount}), 0)::bigint`.mapWith(Number) }).from(expenses).where(and(gte(expenses.spentOn, r.from), sql`${expenses.spentOn} <= ${r.to}`)),
  ]);
  return { revenue: money.net, orders: placed.n, completed: placed.completed, cancelled: placed.cancelled, expenses: spent.sum };
}

export async function report(db: DB, r: Range) {
  const length = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000) + 1;
  const before: Range = { from: addDays(r.from, -length), to: addDays(r.from, -1) };
  const day = indiaDay(payments.createdAt);
  const placedDay = indiaDay(orders.createdAt);
  const [now, previous, money, placed, top, methods, team, stars, tax, byExpense] = await Promise.all([
    sums(db, r),
    sums(db, before),
    db.select({ day, net }).from(payments).where(verified(r)).groupBy(sql`1`),
    db.select({ day: placedDay, n: count }).from(orders).where(within(orders.createdAt, r)).groupBy(sql`1`),
    db.select({ name: orderItems.name, unit: orderItems.unit, amount: sql<number>`sum(${orderItems.amount})::bigint`.mapWith(Number), qty: sql<number>`sum(coalesce(${orderItems.actualQty}, ${orderItems.qty}))::bigint`.mapWith(Number), orders: sql<number>`count(distinct ${orderItems.orderId})::int` })
      .from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).where(and(within(orders.createdAt, r), sql`${orders.status} <> 'cancelled'`)).groupBy(orderItems.name, orderItems.unit).orderBy(desc(sql`3`)).limit(8),
    db.select({ method: payments.method, net }).from(payments).where(verified(r)).groupBy(payments.method),
    staffTable(db, r),
    db.select({ avg: sql<number>`coalesce(avg(${reviews.rating}), 0)::float`, n: count }).from(reviews).innerJoin(orders, eq(orders.id, reviews.orderId)).where(within(orders.createdAt, r)),
    db.select({ sum: sql<number>`coalesce(sum(${orders.tax}), 0)::bigint`.mapWith(Number) }).from(orders).where(and(within(orders.createdAt, r), eq(orders.status, "completed"))),
    db.select({ name: expenses.category, amount: sql<number>`sum(${expenses.amount})::bigint`.mapWith(Number) }).from(expenses).where(and(gte(expenses.spentOn, r.from), sql`${expenses.spentOn} <= ${r.to}`)).groupBy(expenses.category).orderBy(desc(sql`2`)),
  ]);
  const series = Array.from({ length }, (_, i) => {
    const d = addDays(r.from, i);
    return { day: d, revenue: money.find((m) => m.day === d)?.net ?? 0, orders: placed.find((p) => p.day === d)?.n ?? 0 };
  });
  return { range: r, now, previous, series, top, methods, team, rating: stars[0], tax: tax[0].sum, byExpense };
}
export type Report = Awaited<ReturnType<typeof report>>;

export async function staffTable(db: DB, r: Range) {
  const inRange = sql`${tasks.status} = 'done' and ${tasks.doneAt} >= ${dayStart(r.from).toISOString()}::timestamptz and ${tasks.doneAt} < ${dayStart(addDays(r.to, 1)).toISOString()}::timestamptz`;
  const rows = await db.select({
    id: users.id, name: users.name, phone: users.phone, active: users.active, available: staff.available, vehicle: staff.vehicle, area: staff.area, perTrip: staff.perTrip,
    open: sql<number>`(count(${tasks.id}) filter (where ${tasks.status} in ('assigned','accepted','on_way')))::int`,
    trips: sql<number>`(count(${tasks.id}) filter (where ${inRange}))::int`,
    rejected: sql<number>`(count(${tasks.id}) filter (where ${tasks.status} = 'rejected'))::int`,
    earned: sql<number>`(coalesce(sum(${tasks.earning}) filter (where ${inRange}), 0))::int`,
    cashTaken: sql<number>`(coalesce(sum(${tasks.cash}) filter (where ${tasks.status} = 'done'), 0))::int`,
    minutes: sql<number | null>`(avg(extract(epoch from (${tasks.doneAt} - ${tasks.acceptedAt})) / 60) filter (where ${inRange}))::float`,
  }).from(users).innerJoin(staff, eq(staff.userId, users.id)).leftJoin(tasks, eq(tasks.staffId, users.id)).groupBy(users.id, staff.userId).orderBy(desc(users.active), users.name);
  const [ledger, stars] = await Promise.all([
    db.select({ id: staffLedger.staffId, sum: sql<number>`sum(${staffLedger.amount})::int` }).from(staffLedger).where(eq(staffLedger.kind, "handover")).groupBy(staffLedger.staffId),
    db.select({ id: reviews.staffId, avg: sql<number>`avg(${reviews.staffRating})::float`, n: sql<number>`count(${reviews.staffRating})::int` }).from(reviews).groupBy(reviews.staffId),
  ]);
  return rows.map((r) => ({ ...r, cashInHand: r.cashTaken - (ledger.find((l) => l.id === r.id)?.sum ?? 0), rating: stars.find((s) => s.id === r.id && s.n > 0)?.avg ?? null }));
}

export async function dashboard(db: DB) {
  const day = today();
  const [stages, [checks], [tripsToday], [todayMoney], [waitingPlans], [dueTotal]] = await Promise.all([
    db.select({ status: orders.status, n: count }).from(orders).where(inArray(orders.status, OPEN_STATUSES)).groupBy(orders.status),
    db.select({ n: count, sum: sql<number>`coalesce(sum(${payments.amount}), 0)::int` }).from(payments).where(eq(payments.status, "submitted")),
    db.select({
      pickups: sql<number>`(count(*) filter (where ${orders.pickupDate} <= ${day} and ${orders.status} in ('placed','pickup_assigned')))::int`,
      deliveries: sql<number>`(count(*) filter (where ${orders.deliveryDate} <= ${day} and ${orders.status} in ('picked_up','processing','ready','delivery_assigned','out_for_delivery')))::int`,
      late: sql<number>`(count(*) filter (where ${orders.deliveryDate} < ${day} and ${orders.status} in ('picked_up','processing','ready','delivery_assigned','out_for_delivery')))::int`,
    }).from(orders),
    db.select({ net }).from(payments).where(verified({ from: day, to: day })),
    db.select({ n: count }).from(memberships).where(eq(memberships.status, "pending")),
    db.select({ sum: sql<number>`coalesce(sum(${orders.total} - ${orders.paid}), 0)::bigint`.mapWith(Number) }).from(orders).where(and(inArray(orders.status, OPEN_STATUSES), sql`${orders.total} > ${orders.paid}`)),
  ]);
  const at = (...s: OrderStatus[]) => stages.filter((x) => s.includes(x.status)).reduce((a, b) => a + b.n, 0);
  return { stages, at, open: stages.reduce((a, b) => a + b.n, 0), checks, trips: tripsToday, today: todayMoney.net, waitingPlans: waitingPlans.n, due: dueTotal.sum };
}

export async function staffStats(db: DB, staffId: number) {
  const day = today();
  const done = and(eq(tasks.staffId, staffId), eq(tasks.status, "done"));
  const taskDay = sql<string>`to_char(${tasks.doneAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`;
  const daily = await db.select({ day: taskDay, kind: tasks.kind, n: count, earned: sql<number>`sum(${tasks.earning})::int`, cash: sql<number>`sum(${tasks.cash})::int` })
    .from(tasks).where(and(done, gte(tasks.doneAt, dayStart(addDays(day, -60))))).groupBy(sql`1`, tasks.kind);
  const [stars] = await db.select({ avg: sql<number | null>`avg(${reviews.staffRating})::float`, n: sql<number>`count(${reviews.staffRating})::int` }).from(reviews).where(eq(reviews.staffId, staffId));
  const [answers] = await db.select({ done: sql<number>`(count(*) filter (where ${tasks.status} = 'done'))::int`, rejected: sql<number>`(count(*) filter (where ${tasks.status} = 'rejected'))::int` }).from(tasks).where(eq(tasks.staffId, staffId));
  const sum = (pick: (d: (typeof daily)[number]) => number, from: string, to = day) => daily.filter((d) => d.day >= from && d.day <= to).reduce((a, d) => a + pick(d), 0);
  const month = `${day.slice(0, 7)}-01`;
  return {
    today: { pickups: sum((d) => (d.kind === "pickup" ? d.n : 0), day), deliveries: sum((d) => (d.kind === "delivery" ? d.n : 0), day), earned: sum((d) => d.earned, day), cash: sum((d) => d.cash, day) },
    month: { trips: sum((d) => d.n, month), earned: sum((d) => d.earned, month) },
    series: Array.from({ length: 14 }, (_, i) => { const d = addDays(day, i - 13); return { day: d, earned: sum((x) => x.earned, d, d), trips: sum((x) => x.n, d, d) }; }),
    rating: stars.n ? stars.avg : null, ratings: stars.n, done: answers.done, acceptRate: answers.done + answers.rejected ? Math.round((answers.done / (answers.done + answers.rejected)) * 100) : null,
  };
}
