import { randomInt } from "node:crypto";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  addresses, coupons, orderItems, orders, payments, reviews, services, tasks, users,
  type AddressSnap, type PayMethod, type Rates,
} from "@/db/schema";
import { addDays, fmtDay, isDay, slotLabel, today } from "@/lib/dates";
import { earliestDelivery, MAX_PICKUP_DAYS, openSlots } from "@/lib/booking";
import { rupees } from "@/lib/money";
import { priceOrder, type Bill } from "@/lib/pricing";
import { CAN_REWEIGH, CUSTOMER_CAN_CANCEL, OPEN_TASKS, OWNER_CAN_CANCEL } from "@/lib/status";
import { allow, event, lockOrder, log, need, nextNumber, notify, owners, tx, UserError, type Ctx } from "./ctx";
import { activePlan, addPoints, rewardOrder } from "./loyalty";
import { getSettings } from "./settings";
import { autoAssign } from "./tasks";

export type Order = typeof orders.$inferSelect;
export type CartItem = { serviceId: number; qty: number };
export type BookingInput = {
  requestKey: string; items: CartItem[]; express: boolean; addressId: number; pickupDate: string; pickupSlot: string;
  deliveryDate: string; deliverySlot: string; notes: string; payMethod: PayMethod; couponCode: string; points: number;
};
const newOtp = () => String(randomInt(1000, 10_000));

/** Checks every rule of a coupon for this customer and says which one failed. */
export async function checkCoupon(db: DB, code: string, customerId: number, itemsTotal: number) {
  const [c] = await db.select().from(coupons).where(eq(coupons.code, code.trim().toUpperCase()));
  if (!c || !c.active) throw new UserError("This coupon code does not exist.");
  const day = today();
  if (day < c.startsOn) throw new UserError(`This coupon starts on ${fmtDay(c.startsOn)}.`);
  if (day > c.endsOn) throw new UserError("This coupon has ended.");
  if (c.usageLimit !== null && c.used >= c.usageLimit) throw new UserError("This coupon has been fully used.");
  if (itemsTotal < c.minOrder) throw new UserError(`Add ${rupees(c.minOrder - itemsTotal)} more to use this coupon.`);
  const past = await db.select({ couponId: orders.couponId }).from(orders).where(and(eq(orders.customerId, customerId), ne(orders.status, "cancelled")));
  if (c.firstOrderOnly && past.length) throw new UserError("This coupon is for a first order only.");
  if (past.filter((o) => o.couponId === c.id).length >= c.perCustomer) throw new UserError("You have already used this coupon.");
  return c;
}

async function loadCart(db: DB, items: CartItem[]) {
  const wanted = items.filter((i) => i.qty > 0);
  if (!wanted.length) throw new UserError("Add at least one service.");
  const rows = await db.select().from(services).where(and(inArray(services.id, wanted.map((i) => i.serviceId)), eq(services.active, true)));
  return wanted.map((i) => {
    const s = need(rows.find((r) => r.id === i.serviceId), "A service in your list is no longer offered. Remove it and try again.");
    const max = s.unit === "kg" ? 100_000 : 500;
    if (!Number.isInteger(i.qty) || i.qty > max) throw new UserError(`Check the quantity for ${s.name}.`);
    return { service: s, qty: i.qty };
  });
}

/** The bill before booking. Coupon trouble comes back as a message, so the rest of the bill still shows. */
export async function quote(db: DB, customerId: number, v: { items: CartItem[]; express: boolean; couponCode?: string; points?: number }) {
  const s = await getSettings(db);
  const cart = await loadCart(db, v.items);
  const lines = cart.map((c) => ({ unit: c.service.unit, price: c.service.price, minQty: c.service.minQty, qty: c.qty }));
  const member = await activePlan(db, customerId);
  const rates: Rates = {
    expressPercent: s.expressPercent, deliveryFee: s.deliveryFee, freeDeliveryAbove: s.freeDeliveryAbove, taxRate: s.taxRate, pointValue: s.pointValue,
    memberPercent: member?.plan.discountPercent ?? 0, memberFreeDelivery: member?.plan.freeDelivery ?? false, coupon: null,
  };
  const plain = priceOrder({ lines, express: v.express, rates });
  let coupon: typeof coupons.$inferSelect | null = null;
  let couponError: string | null = null;
  if (v.couponCode?.trim()) {
    try {
      coupon = await checkCoupon(db, v.couponCode, customerId, plain.itemsTotal);
      rates.coupon = { kind: coupon.kind, value: coupon.value, maxDiscount: coupon.maxDiscount };
    } catch (e) {
      if (!(e instanceof UserError)) throw e;
      couponError = e.message;
    }
  }
  const bill = priceOrder({ lines, express: v.express, rates, points: v.points });
  return { bill, cart, rates, coupon, couponError, settings: s };
}

const billColumns = (b: Bill) => ({
  itemsTotal: b.itemsTotal, expressFee: b.expressFee, deliveryFee: b.deliveryFee, memberDiscount: b.memberDiscount,
  couponDiscount: b.couponDiscount, pointsUsed: b.pointsUsed, pointsDiscount: b.pointsDiscount, tax: b.tax, total: b.total,
});

export async function placeOrder(ctx: Ctx, v: BookingInput) {
  allow(ctx, "customer");
  if (v.requestKey.length < 8) throw new UserError("Refresh the page and try again.");
  return tx(ctx, async (c) => {
    // Holding the customer's row makes a double tap wait, then find the first order.
    const [me] = await c.db.select().from(users).where(eq(users.id, c.actor.id)).for("update");
    const [same] = await c.db.select().from(orders).where(eq(orders.requestKey, v.requestKey));
    if (same) {
      if (same.customerId !== me.id) throw new UserError("Refresh the page and try again.");
      return same;
    }
    const q = await quote(c.db, me.id, v);
    if (q.couponError) throw new UserError(q.couponError);
    if (!Number.isInteger(v.points) || v.points < 0 || v.points > me.points) throw new UserError(`You have ${me.points} reward points.`);

    const [found] = await c.db.select().from(addresses).where(and(eq(addresses.id, v.addressId), eq(addresses.userId, me.id), eq(addresses.archived, false)));
    const a = need(found, "Choose a pickup address.");
    const s = q.settings;
    if (s.pincodes.length && !s.pincodes.includes(a.pincode)) throw new UserError(`We do not serve pincode ${a.pincode} yet.`);

    if (![v.pickupDate, v.deliveryDate].every(isDay)) throw new UserError("Choose the pickup and delivery days.");
    if (v.pickupDate > addDays(today(), MAX_PICKUP_DAYS) || !openSlots(s, v.pickupDate).includes(v.pickupSlot)) throw new UserError("That pickup time is no longer free. Choose another one.");
    const first = earliestDelivery(v.pickupDate, q.cart.map((i) => i.service.hours), v.express, s);
    if (v.deliveryDate < first) throw new UserError(`The earliest delivery for these clothes is ${fmtDay(first)}.`);
    if (v.deliveryDate > addDays(first, 30) || !openSlots(s, v.deliveryDate).includes(v.deliverySlot)) throw new UserError("Choose another delivery time.");

    if (q.coupon) {
      const [used] = await c.db.update(coupons).set({ used: sql`${coupons.used} + 1` })
        .where(and(eq(coupons.id, q.coupon.id), sql`(${coupons.usageLimit} is null or ${coupons.used} < ${coupons.usageLimit})`)).returning({ id: coupons.id });
      need(used, "This coupon has been fully used.");
    }
    const day = today().replaceAll("-", "").slice(2);
    const n = await nextNumber(c, "order", day);
    const snap: AddressSnap = { label: a.label, line1: a.line1, landmark: a.landmark, city: a.city, pincode: a.pincode, lat: a.lat, lng: a.lng };
    const [order] = await c.db.insert(orders).values({
      number: `LP-${day}-${String(n).padStart(3, "0")}`, requestKey: v.requestKey, customerId: me.id, address: snap,
      pickupDate: v.pickupDate, pickupSlot: v.pickupSlot, deliveryDate: v.deliveryDate, deliverySlot: v.deliverySlot,
      express: v.express, notes: v.notes.trim().slice(0, 500), payMethod: v.payMethod, couponId: q.coupon?.id, couponCode: q.coupon?.code,
      rates: q.rates, otp: newOtp(), ...billColumns(q.bill),
    }).returning();
    await c.db.insert(orderItems).values(q.cart.map((i, x) => ({
      orderId: order.id, serviceId: i.service.id, name: i.service.name, unit: i.service.unit, price: i.service.price, minQty: i.service.minQty, qty: i.qty, amount: q.bill.lines[x],
    })));
    await addPoints(c, me.id, -q.bill.pointsUsed, `Used on ${order.number}`, order.id);
    await event(c, order.id, "Order placed", "placed");
    await notify(c, me.id, { title: `Order ${order.number} is placed`, body: `Pickup ${fmtDay(order.pickupDate)}, ${slotLabel(order.pickupSlot)}.`, url: `/app/orders/${order.id}` });
    await notify(c, await owners(c), { title: `New order ${order.number}`, body: `${me.name}, ${rupees(order.total)}${order.express ? ", express" : ""}`, url: `/owner/orders/${order.id}` });
    if (s.autoAssign) await autoAssign(c, order, "pickup");
    return order;
  });
}

/** Sets the real weights and works out the final bill with the charges from the day of booking. */
export async function applyWeights(c: Ctx, order: Order, actual: { id: number; qty: number }[]) {
  const items = await c.db.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.id));
  const next = items.map((i) => {
    const { qty } = need(actual.find((a) => a.id === i.id), `Enter the quantity for ${i.name}.`);
    if (!Number.isInteger(qty) || qty < 0 || qty > (i.unit === "kg" ? 100_000 : 500)) throw new UserError(`Check the quantity for ${i.name}.`);
    return { ...i, qty };
  });
  const given = next.filter((i) => i.qty > 0);
  if (!given.length) throw new UserError("Enter the weight or count of at least one item.");
  const bill = priceOrder({ lines: given, express: order.express, rates: order.rates, points: order.pointsUsed });
  for (const i of next) {
    const at = given.indexOf(i);
    await c.db.update(orderItems).set({ actualQty: i.qty, amount: at < 0 ? 0 : bill.lines[at] }).where(eq(orderItems.id, i.id));
  }
  await addPoints(c, order.customerId, order.pointsUsed - bill.pointsUsed, `Not needed on ${order.number}`, order.id);
  await c.db.update(orders).set({ ...billColumns(bill), weighed: true }).where(eq(orders.id, order.id));
  if (bill.total !== order.total || !order.weighed) {
    await event(c, order.id, `Final bill is ${rupees(bill.total)}${bill.total !== order.total ? ` (was ${rupees(order.total)})` : ""}`);
    await notify(c, order.customerId, { title: `Final bill ${rupees(bill.total)}`, body: `Your clothes for ${order.number} are weighed and counted.`, url: `/app/orders/${order.id}` });
  }
  return bill;
}

export async function reweigh(ctx: Ctx, orderId: number, actual: { id: number; qty: number }[]) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const order = await lockOrder(c, orderId);
    if (!CAN_REWEIGH.includes(order.status)) throw new UserError("Weights can be changed only while the clothes are with you.");
    const bill = await applyWeights(c, order, actual);
    await log(c, "Corrected weights", `${order.number}: ${rupees(order.total)} to ${rupees(bill.total)}`, `/owner/orders/${order.id}`);
  });
}

export async function startProcessing(ctx: Ctx, orderId: number) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, orderId);
    if (o.status !== "picked_up") throw new UserError("Only picked-up clothes can go into the laundry.");
    await c.db.update(orders).set({ status: "processing" }).where(eq(orders.id, o.id));
    await event(c, o.id, "Laundry started", "processing");
    await notify(c, o.customerId, { title: "Your clothes are being cleaned", body: `Order ${o.number}`, url: `/app/orders/${o.id}` });
    await log(c, "Started laundry", o.number, `/owner/orders/${o.id}`);
  });
}
export async function markReady(ctx: Ctx, orderId: number) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, orderId);
    if (o.status !== "processing") throw new UserError("Only clothes in the laundry can be marked ready.");
    const [ready] = await c.db.update(orders).set({ status: "ready" }).where(eq(orders.id, o.id)).returning();
    await event(c, o.id, "Clean, folded and packed", "ready");
    await notify(c, o.customerId, { title: "Your clothes are ready", body: `Delivery ${fmtDay(o.deliveryDate)}, ${slotLabel(o.deliverySlot)}.`, url: `/app/orders/${o.id}` });
    await log(c, "Marked ready", o.number, `/owner/orders/${o.id}`);
    if ((await getSettings(c.db)).autoAssign) await autoAssign(c, ready, "delivery");
  });
}

/** Adds up real payments. A delivered order with nothing left to pay is completed here, and only here. */
export async function settle(c: Ctx, orderId: number) {
  const [{ paid }] = await c.db.select({ paid: sql<number>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amount} else ${payments.amount} end), 0)::int` })
    .from(payments).where(and(eq(payments.orderId, orderId), eq(payments.status, "verified")));
  const [o] = await c.db.update(orders).set({ paid }).where(eq(orders.id, orderId)).returning();
  if (o.status !== "delivered" || o.paid < o.total) return o;
  const [done] = await c.db.update(orders).set({ status: "completed", completedAt: new Date() }).where(eq(orders.id, orderId)).returning();
  const earned = await rewardOrder(c, done);
  await event(c, o.id, "Payment received. Order completed", "completed");
  await notify(c, o.customerId, { title: "Order completed", body: earned ? `Thank you. You earned ${earned} reward points.` : "Thank you for your order.", url: `/app/orders/${o.id}` });
  return done;
}

export async function cancelOrder(ctx: Ctx, orderId: number, reason: string) {
  allow(ctx, "customer", "owner");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, orderId);
    const mine = c.actor.role === "customer";
    if (mine && o.customerId !== c.actor.id) need(null);
    if (!(mine ? CUSTOMER_CAN_CANCEL : OWNER_CAN_CANCEL).includes(o.status)) {
      throw new UserError(mine ? "The clothes are already with us, so this order cannot be cancelled here. Contact support." : "This order can no longer be cancelled.");
    }
    const why = reason.trim().slice(0, 200);
    if (why.length < 3) throw new UserError("Give a short reason.");
    const open = await c.db.update(tasks).set({ status: "cancelled" }).where(and(eq(tasks.orderId, o.id), inArray(tasks.status, OPEN_TASKS))).returning();
    await c.db.update(orders).set({ status: "cancelled", cancelReason: why }).where(eq(orders.id, o.id));
    if (o.couponId) await c.db.update(coupons).set({ used: sql`greatest(0, ${coupons.used} - 1)` }).where(eq(coupons.id, o.couponId));
    await addPoints(c, o.customerId, o.pointsUsed, `Returned from ${o.number}`, o.id);
    await event(c, o.id, `Cancelled by ${mine ? "customer" : "laundry"}: ${why}`, "cancelled");
    if (mine) await notify(c, await owners(c), { title: `${o.number} was cancelled`, body: o.paid ? `Refund ${rupees(o.paid)} is due. ${why}` : why, url: `/owner/orders/${o.id}` });
    else await notify(c, o.customerId, { title: `Order ${o.number} was cancelled`, body: why, url: `/app/orders/${o.id}` });
    await notify(c, open.map((t) => t.staffId), { title: "A trip was cancelled", body: `Order ${o.number}`, url: "/rider" });
    await log(c, "Cancelled an order", `${o.number}: ${why}`, `/owner/orders/${o.id}`);
  });
}

export async function issueOtp(ctx: Ctx, orderId: number) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, orderId);
    if (["delivered", "completed", "cancelled"].includes(o.status)) throw new UserError("This order no longer needs a delivery code.");
    await c.db.update(orders).set({ otp: newOtp(), otpTries: 0 }).where(eq(orders.id, o.id));
    await notify(c, o.customerId, { title: "You have a new delivery code", body: `Open order ${o.number} to see it.`, url: `/app/orders/${o.id}` });
    await log(c, "Issued a new delivery code", o.number, `/owner/orders/${o.id}`);
  });
}

export async function reviewOrder(ctx: Ctx, v: { orderId: number; rating: number; staffRating: number | null; comment: string }) {
  allow(ctx, "customer");
  const good = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;
  if (!good(v.rating) || (v.staffRating !== null && !good(v.staffRating))) throw new UserError("Choose from 1 to 5 stars.");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, v.orderId);
    if (o.customerId !== c.actor.id) need(null);
    if (!["delivered", "completed"].includes(o.status)) throw new UserError("You can review an order after it is delivered.");
    const [trip] = await c.db.select().from(tasks).where(and(eq(tasks.orderId, o.id), eq(tasks.kind, "delivery"), eq(tasks.status, "done")));
    const [row] = await c.db.insert(reviews).values({ orderId: o.id, customerId: o.customerId, staffId: trip?.staffId, rating: v.rating, staffRating: v.staffRating, comment: v.comment.trim().slice(0, 600) })
      .onConflictDoNothing().returning();
    need(row, "You have already reviewed this order.");
    await notify(c, await owners(c), { title: `${v.rating}-star review`, body: v.comment.trim().slice(0, 100) || `From ${c.actor.name}`, url: "/owner/reviews" });
  });
}
