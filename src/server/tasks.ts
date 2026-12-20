import { and, eq, inArray, sql } from "drizzle-orm";
import { orders, payments, staff, tasks, users, type TaskKind } from "@/db/schema";
import { pickStaff } from "@/lib/assign";
import { dayStart, today } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { OPEN_TASKS } from "@/lib/status";
import { allow, event, lockOrder, log, need, notify, owners, tx, UserError, type Ctx } from "./ctx";
import { applyWeights, settle, type Order } from "./orders";
import { savePhoto } from "./photos";
import { getSettings } from "./settings";

export const MAX_OTP_TRIES = 5;

async function give(c: Ctx, order: Order, kind: TaskKind, staffId: number) {
  const [found] = await c.db.select({ id: users.id, name: users.name }).from(users)
    .where(and(eq(users.id, staffId), eq(users.role, "delivery"), eq(users.active, true)));
  const person = need(found, "Choose a delivery person who is active.");
  const dropped = await c.db.update(tasks).set({ status: "cancelled" })
    .where(and(eq(tasks.orderId, order.id), inArray(tasks.status, OPEN_TASKS))).returning();
  await c.db.insert(tasks).values({ orderId: order.id, kind, staffId });
  const status = kind === "pickup" ? "pickup_assigned" : "delivery_assigned";
  await c.db.update(orders).set({ status }).where(eq(orders.id, order.id));
  await event(c, order.id, `${kind === "pickup" ? "Pickup" : "Delivery"} given to ${person.name}`, status);
  await notify(c, staffId, { title: kind === "pickup" ? "New pickup for you" : "New delivery for you", body: `${order.number}, ${order.address.line1}, ${order.address.pincode}`, url: "/rider" });
  await notify(c, dropped.map((t) => t.staffId).filter((id) => id !== staffId), { title: "A trip was given to someone else", body: `Order ${order.number}`, url: "/rider" });
  return person;
}

/** Picks a free person. With nobody free, the order stays where it is and the owner is told. */
export async function autoAssign(c: Ctx, order: Order, kind: TaskKind) {
  const from = dayStart(today()).toISOString();
  const isOpen = sql`${tasks.status} in ('assigned', 'accepted', 'on_way')`;
  const rows = await c.db.select({
    id: staff.userId, area: staff.area,
    openTasks: sql<number>`(count(${tasks.id}) filter (where ${isOpen}))::int`,
    doneToday: sql<number>`(count(${tasks.id}) filter (where ${tasks.status} = 'done' and ${tasks.doneAt} >= ${from}::timestamptz))::int`,
    samePincode: sql<number>`(count(${tasks.id}) filter (where ${isOpen} and ${orders.address}->>'pincode' = ${order.address.pincode}::text))::int`,
    refused: sql<number>`(count(${tasks.id}) filter (where ${tasks.orderId} = ${order.id}::int and ${tasks.kind} = ${kind}::text and ${tasks.status} = 'rejected'))::int`,
  }).from(staff).innerJoin(users, eq(users.id, staff.userId)).leftJoin(tasks, eq(tasks.staffId, staff.userId)).leftJoin(orders, eq(orders.id, tasks.orderId))
    .where(and(eq(users.active, true), eq(staff.available, true))).groupBy(staff.userId, staff.area);
  const place = `${order.address.line1} ${order.address.landmark} ${order.address.pincode}`.toLowerCase();
  const areaMatch = (area: string) => area.toLowerCase().split(",").some((a) => a.trim().length > 2 && place.includes(a.trim()));
  const best = pickStaff(rows.filter((r) => r.refused === 0).map((r) => ({ ...r, areaMatch: areaMatch(r.area) })));
  if (best === null) {
    await notify(c, await owners(c), { title: `${order.number} needs a ${kind} person`, body: "Nobody is available right now. Choose someone yourself.", url: `/owner/orders/${order.id}` });
    return null;
  }
  return give(c, order, kind, best);
}

export async function assignStaff(ctx: Ctx, orderId: number, staffId: number | "auto") {
  allow(ctx, "owner");
  return tx(ctx, async (c) => {
    const o = await lockOrder(c, orderId);
    const kind: TaskKind | null = ["placed", "pickup_assigned"].includes(o.status) ? "pickup" : ["ready", "delivery_assigned"].includes(o.status) ? "delivery" : null;
    if (!kind) throw new UserError("This order does not need a delivery person right now.");
    const person = staffId === "auto" ? need(await autoAssign(c, o, kind), "Nobody is available right now. Choose someone yourself.") : await give(c, o, kind, staffId);
    await log(c, `Assigned ${kind}`, `${o.number} to ${person.name}`, `/owner/orders/${o.id}`);
    return person.name;
  });
}

/** Finds the rider's own task, with its order held for the change. */
async function myTask(c: Ctx, taskId: number) {
  const [t] = await c.db.select().from(tasks).where(and(eq(tasks.id, taskId), eq(tasks.staffId, c.actor.id)));
  const order = await lockOrder(c, need(t).orderId);
  const [task] = await c.db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!OPEN_TASKS.includes(task.status)) throw new UserError("This trip is already closed.");
  return { task, order };
}

export async function answerTask(ctx: Ctx, taskId: number, accept: boolean, reason = "") {
  allow(ctx, "delivery");
  await tx(ctx, async (c) => {
    const { task, order } = await myTask(c, taskId);
    if (task.status !== "assigned") throw new UserError("You have already answered this one.");
    if (accept) {
      await c.db.update(tasks).set({ status: "accepted", acceptedAt: new Date() }).where(eq(tasks.id, task.id));
      await event(c, order.id, `${c.actor.name} accepted the ${task.kind}`);
      return;
    }
    const why = reason.trim().slice(0, 200);
    if (why.length < 3) throw new UserError("Give a short reason.");
    await c.db.update(tasks).set({ status: "rejected", reason: why }).where(eq(tasks.id, task.id));
    const [back] = await c.db.update(orders).set({ status: task.kind === "pickup" ? "placed" : "ready" }).where(eq(orders.id, order.id)).returning();
    await event(c, order.id, `${c.actor.name} could not take the ${task.kind}: ${why}`);
    const next = (await getSettings(c.db)).autoAssign ? await autoAssign(c, back, task.kind) : null;
    await notify(c, await owners(c), { title: `${c.actor.name} rejected a ${task.kind}`, body: `${order.number}: ${why}. ${next ? `Given to ${next.name}.` : "Choose someone else."}`, url: `/owner/orders/${order.id}` });
  });
}

export async function startTrip(ctx: Ctx, taskId: number) {
  allow(ctx, "delivery");
  await tx(ctx, async (c) => {
    const { task, order } = await myTask(c, taskId);
    if (task.status !== "accepted") throw new UserError("Accept the trip first.");
    await c.db.update(tasks).set({ status: "on_way" }).where(eq(tasks.id, task.id));
    const url = `/app/orders/${order.id}`;
    if (task.kind === "delivery") {
      await c.db.update(orders).set({ status: "out_for_delivery" }).where(eq(orders.id, order.id));
      await event(c, order.id, `${c.actor.name} is on the way with the clothes`, "out_for_delivery");
      await notify(c, order.customerId, { title: "Your clothes are on the way", body: `Share your delivery code with ${c.actor.name} only after you get the clothes.`, url });
    } else {
      await event(c, order.id, `${c.actor.name} is on the way to pick up`);
      await notify(c, order.customerId, { title: "Pickup is on the way", body: `${c.actor.name} is coming for your clothes.`, url });
    }
  });
}

async function closeTask(c: Ctx, taskId: number, cash = 0) {
  const [me] = await c.db.select().from(staff).where(eq(staff.userId, c.actor.id));
  await c.db.update(tasks).set({ status: "done", doneAt: new Date(), earning: me?.perTrip ?? 0, cash, lat: null, lng: null, locatedAt: null }).where(eq(tasks.id, taskId));
}

/** The customer sees how far away the trip is. Works only during a trip, and only for the rider's own task. */
export async function shareLocation(ctx: Ctx, taskId: number, lat: number, lng: number) {
  allow(ctx, "delivery");
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return;
  await ctx.db.update(tasks).set({ lat: lat.toFixed(5), lng: lng.toFixed(5), locatedAt: new Date() })
    .where(and(eq(tasks.id, taskId), eq(tasks.staffId, ctx.actor.id), eq(tasks.status, "on_way")));
}

export async function confirmPickup(ctx: Ctx, v: { taskId: number; items: { id: number; qty: number }[]; photos: string[] }) {
  allow(ctx, "delivery");
  if (v.photos.length > 4) throw new UserError("Add up to 4 photos.");
  return tx(ctx, async (c) => {
    const { task, order } = await myTask(c, v.taskId);
    if (task.kind !== "pickup" || task.status !== "on_way") throw new UserError("Start the trip first.");
    for (const p of v.photos) await savePhoto(c, p, "pickup", order.id);
    await closeTask(c, task.id);
    await c.db.update(orders).set({ status: "picked_up" }).where(eq(orders.id, order.id));
    await event(c, order.id, `Clothes picked up by ${c.actor.name}`, "picked_up");
    const bill = await applyWeights(c, order, v.items);
    await notify(c, await owners(c), { title: `${order.number} is picked up`, body: `Final bill ${rupees(bill.total)}. Start the laundry when it arrives.`, url: `/owner/orders/${order.id}` });
    return bill.total;
  });
}

type DeliveryResult = { done: Order } | { left: number };

export async function confirmDelivery(ctx: Ctx, v: { taskId: number; otp: string; cash: number; photo?: string }) {
  allow(ctx, "delivery");
  const result = await tx<DeliveryResult>(ctx, async (c) => {
    const { task, order } = await myTask(c, v.taskId);
    if (task.kind !== "delivery" || task.status !== "on_way") throw new UserError("Start the trip first.");
    if (order.otpTries >= MAX_OTP_TRIES) return { left: 0 };
    if (v.otp.trim() !== order.otp) {
      // Saved instead of thrown, so that the wrong try is counted.
      await c.db.update(orders).set({ otpTries: order.otpTries + 1 }).where(eq(orders.id, order.id));
      const left = MAX_OTP_TRIES - order.otpTries - 1;
      if (left === 0) await notify(c, await owners(c), { title: `Delivery code locked for ${order.number}`, body: `${c.actor.name} entered a wrong code ${MAX_OTP_TRIES} times.`, url: `/owner/orders/${order.id}` });
      return { left };
    }
    const due = Math.max(0, order.total - order.paid);
    if (!Number.isInteger(v.cash) || v.cash < 0 || v.cash > due) throw new UserError(due ? `Cash cannot be more than ${rupees(due)}.` : "This order is already paid. Do not take cash.");
    if (v.photo) await savePhoto(c, v.photo, "delivery", order.id);
    await closeTask(c, task.id, v.cash);
    if (v.cash) await c.db.insert(payments).values({ orderId: order.id, customerId: order.customerId, method: "cash", amount: v.cash, status: "verified", collectedBy: c.actor.id, note: "Collected at delivery" });
    await c.db.update(orders).set({ status: "delivered", deliveredAt: new Date() }).where(eq(orders.id, order.id));
    await event(c, order.id, `Delivered by ${c.actor.name}. Code checked`, "delivered");
    const done = await settle(c, order.id);
    await notify(c, await owners(c), { title: `${order.number} is delivered`, body: done.status === "completed" ? "Paid in full." : `${rupees(done.total - done.paid)} is still to be paid.`, url: `/owner/orders/${order.id}` });
    return { done };
  });
  if ("done" in result) return result.done;
  throw new UserError(result.left ? `That code is not correct. ${result.left} ${result.left === 1 ? "try" : "tries"} left.` : "Too many wrong codes. Ask the laundry for a new code.");
}

export async function setAvailable(ctx: Ctx, available: boolean) {
  allow(ctx, "delivery");
  await ctx.db.update(staff).set({ available }).where(eq(staff.userId, ctx.actor.id));
}

export async function setUserActive(ctx: Ctx, userId: number, active: boolean) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const [found] = await c.db.select().from(users).where(eq(users.id, userId)).for("update");
    const u = need(found);
    if (u.role === "owner") throw new UserError("The owner account cannot be switched off.");
    if (!active && u.role === "delivery") {
      const open = await c.db.select().from(tasks).where(and(eq(tasks.staffId, u.id), inArray(tasks.status, OPEN_TASKS)));
      if (open.length) throw new UserError(`${u.name} has ${open.length} open ${open.length === 1 ? "trip" : "trips"}. Give them to someone else first.`);
    }
    await c.db.update(users).set({ active }).where(eq(users.id, u.id));
    await log(c, active ? "Switched an account on" : "Switched an account off", u.name);
  });
}
