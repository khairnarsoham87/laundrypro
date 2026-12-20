import { and, asc, desc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { coupons, notifications, orderEvents, orderItems, orders, payments, photos, tasks, users } from "@/db/schema";
import { saveSettings } from "@/server/settings";
import { cancelOrder, issueOtp, markReady, placeOrder, reviewOrder, reweigh, startProcessing } from "@/server/orders";
import { checkPayment, recordPayment, recordRefund, signed, staffBalance, staffMoney, submitUpi } from "@/server/payments";
import { answerTask, assignStaff, confirmDelivery, confirmPickup, setAvailable, setUserActive, startTrip } from "@/server/tasks";
import { PHOTO, world, type World } from "./world";
import type { Ctx } from "@/server/ctx";

let w: World;
beforeEach(async () => { w = await world(); });

const get = async (id: number) => (await w.db.select().from(orders).where(eq(orders.id, id)))[0];
const lastTask = async (orderId: number) => (await w.db.select().from(tasks).where(eq(tasks.orderId, orderId)).orderBy(desc(tasks.id)))[0];
const itemsOf = (orderId: number) => w.db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(asc(orderItems.id));
const points = async (id: number) => (await w.db.select({ p: users.points }).from(users).where(eq(users.id, id)))[0].p;

async function pickUp(orderId: number, kg = 3000, rider: Ctx = w.sunil) {
  await assignStaff(w.owner, orderId, rider.actor.id);
  const t = await lastTask(orderId);
  await answerTask(rider, t.id, true);
  await startTrip(rider, t.id);
  const items = await itemsOf(orderId);
  await confirmPickup(rider, { taskId: t.id, items: items.map((i) => ({ id: i.id, qty: i.unit === "kg" ? kg : i.qty })), photos: [PHOTO] });
}
async function toDoor(orderId: number, rider: Ctx = w.kiran) {
  await startProcessing(w.owner, orderId);
  await markReady(w.owner, orderId);
  await assignStaff(w.owner, orderId, rider.actor.id);
  const t = await lastTask(orderId);
  await answerTask(rider, t.id, true);
  await startTrip(rider, t.id);
  return t.id;
}

describe("the nine steps", () => {
  it("goes from booking to a completed, paid order", async () => {
    const o = await w.place();
    expect(o).toMatchObject({ status: "placed", itemsTotal: 30_000, deliveryFee: 4000, total: 34_000, weighed: false });
    expect(o.number).toMatch(/^LP-\d{6}-001$/);

    await pickUp(o.id, 4000);
    expect(await get(o.id)).toMatchObject({ status: "picked_up", total: 42_000, weighed: true });
    expect(await w.db.select().from(photos)).toHaveLength(1);

    const trip = await toDoor(o.id);
    const ready = await get(o.id);
    expect(ready.status).toBe("out_for_delivery");
    const done = await confirmDelivery(w.kiran, { taskId: trip, otp: ready.otp, cash: 42_000 });
    expect(done).toMatchObject({ status: "completed", paid: 42_000 });

    const steps = await w.db.select({ s: orderEvents.status }).from(orderEvents).where(eq(orderEvents.orderId, o.id)).orderBy(asc(orderEvents.id));
    expect(steps.map((e) => e.s).filter(Boolean)).toEqual(["placed", "pickup_assigned", "picked_up", "processing", "ready", "delivery_assigned", "out_for_delivery", "delivered", "completed"]);
    expect(await points(w.asha.actor.id)).toBe(8);
    expect(await staffBalance(w.db, w.kiran.actor.id)).toMatchObject({ cashInHand: 42_000, earningsDue: 2500 });

    await reviewOrder(w.asha, { orderId: o.id, rating: 5, staffRating: 4, comment: "Neat folding" });
    await expect(reviewOrder(w.asha, { orderId: o.id, rating: 1, staffRating: null, comment: "" })).rejects.toThrow("already reviewed");
  });

  it("does not let anyone skip a step", async () => {
    const o = await w.place();
    await expect(startProcessing(w.owner, o.id)).rejects.toThrow("picked-up");
    await expect(markReady(w.owner, o.id)).rejects.toThrow("in the laundry");
    await assignStaff(w.owner, o.id, w.sunil.actor.id);
    const t = await lastTask(o.id);
    await expect(startTrip(w.sunil, t.id)).rejects.toThrow("Accept the trip");
    await expect(startTrip(w.kiran, t.id)).rejects.toThrow("could not be found");
    await expect(startProcessing(w.asha, o.id)).rejects.toThrow("does not allow");
  });
});

describe("double taps and two people at once", () => {
  it("makes one order from two taps", async () => {
    const same = w.booking();
    const [a, b] = await Promise.all([placeOrder(w.asha, same), placeOrder(w.asha, same)]);
    expect(a.id).toBe(b.id);
    expect(await w.db.select().from(orders)).toHaveLength(1);
  });
  it("gives different numbers to orders placed together", async () => {
    const list = await Promise.all([w.place(), w.place(), w.place()]);
    expect(new Set(list.map((o) => o.number)).size).toBe(3);
  });
  it("delivers once and takes cash once", async () => {
    const o = await w.place();
    await pickUp(o.id);
    const trip = await toDoor(o.id);
    const { otp, total } = await get(o.id);
    const both = await Promise.allSettled([1, 2].map(() => confirmDelivery(w.kiran, { taskId: trip, otp, cash: total })));
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await w.db.select().from(payments)).toHaveLength(1);
    expect(await points(w.asha.actor.id)).toBe(6);
  });
  it("uses the last coupon only once", async () => {
    await w.place({ couponCode: "fresh20" });
    await expect(w.place({ couponCode: "FRESH20" })).rejects.toThrow("fully used");
  });
});

describe("delivery code", () => {
  it("locks after five wrong codes until the owner gives a new one", async () => {
    const o = await w.place();
    await pickUp(o.id);
    const trip = await toDoor(o.id);
    const { otp, total } = await get(o.id);
    const wrong = otp === "1111" ? "2222" : "1111";
    await expect(confirmDelivery(w.kiran, { taskId: trip, otp: wrong, cash: total })).rejects.toThrow("4 tries left");
    for (let i = 0; i < 4; i++) await confirmDelivery(w.kiran, { taskId: trip, otp: wrong, cash: total }).catch(() => {});
    await expect(confirmDelivery(w.kiran, { taskId: trip, otp, cash: total })).rejects.toThrow("Too many wrong codes");
    expect((await get(o.id)).status).toBe("out_for_delivery");
    await issueOtp(w.owner, o.id);
    expect((await confirmDelivery(w.kiran, { taskId: trip, otp: (await get(o.id)).otp, cash: total })).status).toBe("completed");
  });
});

describe("payments", () => {
  it("counts a UPI payment only after the owner confirms it", async () => {
    const o = await w.place({ payMethod: "upi" });
    await submitUpi(w.asha, { orderId: o.id, reference: "4123 5678 9012" });
    expect((await get(o.id)).paid).toBe(0);
    await expect(submitUpi(w.asha, { orderId: o.id, reference: "999988887777" })).rejects.toThrow("already being checked");
    const [p] = await w.db.select().from(payments);
    await checkPayment(w.owner, p.id, true);
    expect((await get(o.id)).paid).toBe(34_000);
    await expect(checkPayment(w.owner, p.id, true)).rejects.toThrow("already checked");
    const o2 = await w.place({ payMethod: "upi" });
    await expect(submitUpi(w.asha, { orderId: o2.id, reference: "412356789012" })).rejects.toThrow("already used");
  });
  it("lets the customer send the same reference again after a rejection", async () => {
    const o = await w.place({ payMethod: "upi" });
    await submitUpi(w.asha, { orderId: o.id, reference: "412356789012" });
    const [p] = await w.db.select().from(payments);
    await checkPayment(w.owner, p.id, false, "Not in the bank yet");
    await submitUpi(w.asha, { orderId: o.id, reference: "412356789012" });
    expect(await w.db.select().from(payments).where(eq(payments.status, "submitted"))).toHaveLength(1);
  });
  it("shows a balance when the weight goes up after payment, and waits for it", async () => {
    const o = await w.place();
    await recordPayment(w.owner, { orderId: o.id, method: "upi" });
    await pickUp(o.id, 5000);
    const trip = await toDoor(o.id);
    const now = await get(o.id);
    expect(now.total - now.paid).toBe(16_000 - 4000 + 4000);
    const left = await confirmDelivery(w.kiran, { taskId: trip, otp: now.otp, cash: 0 });
    expect(left.status).toBe("delivered");
    await recordPayment(w.owner, { orderId: o.id, method: "cash" });
    expect((await get(o.id)).status).toBe("completed");
  });
  it("asks for a refund when the weight goes down after payment", async () => {
    const o = await w.place();
    await recordPayment(w.owner, { orderId: o.id, method: "upi" });
    await pickUp(o.id, 2000);
    const now = await get(o.id);
    expect(now.paid - now.total).toBe(8000);
    await expect(recordRefund(w.owner, { orderId: o.id, amount: 9000, method: "upi", note: "" })).rejects.toThrow("up to");
    await recordRefund(w.owner, { orderId: o.id, amount: 8000, method: "upi", note: "" });
    expect(await get(o.id)).toMatchObject({ paid: 26_000, total: 26_000 });
  });
  it("does not take more cash than is due", async () => {
    const o = await w.place();
    await pickUp(o.id);
    const trip = await toDoor(o.id);
    const { otp, total } = await get(o.id);
    await expect(confirmDelivery(w.kiran, { taskId: trip, otp, cash: total + 100 })).rejects.toThrow("cannot be more");
  });
  it("keeps staff cash and earnings in balance", async () => {
    const o = await w.place();
    await pickUp(o.id);
    const trip = await toDoor(o.id);
    const { otp, total } = await get(o.id);
    await confirmDelivery(w.kiran, { taskId: trip, otp, cash: total });
    await expect(staffMoney(w.owner, { staffId: w.kiran.actor.id, kind: "handover", amount: total + 1, note: "" })).rejects.toThrow("The most");
    await staffMoney(w.owner, { staffId: w.kiran.actor.id, kind: "handover", amount: total, note: "" });
    await staffMoney(w.owner, { staffId: w.kiran.actor.id, kind: "payout", amount: 2500, note: "" });
    expect(await staffBalance(w.db, w.kiran.actor.id)).toMatchObject({ cashInHand: 0, earningsDue: 0, earned: 2500 });
  });
  it("accepts only a true Razorpay signature", () => {
    expect(signed("order_1|pay_1", "bad", "secret")).toBe(false);
    // A published HMAC-SHA256 example.
    const good = "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8";
    expect(signed("The quick brown fox jumps over the lazy dog", good, "key")).toBe(true);
    expect(signed("The quick brown fox jumps over the lazy dog", good, "other")).toBe(false);
  });
});

describe("cancelling", () => {
  it("returns the coupon and points, and shows the refund", async () => {
    await w.db.update(users).set({ points: 50 }).where(eq(users.id, w.asha.actor.id));
    const o = await w.place({ couponCode: "FRESH20", points: 50 });
    expect(o).toMatchObject({ couponDiscount: 6000, pointsUsed: 50, total: 23_000 });
    expect(await points(w.asha.actor.id)).toBe(0);
    await recordPayment(w.owner, { orderId: o.id, method: "upi" });
    await cancelOrder(w.asha, o.id, "Plans changed");
    expect(await points(w.asha.actor.id)).toBe(50);
    expect((await w.db.select().from(coupons))[0].used).toBe(0);
    await recordRefund(w.owner, { orderId: o.id, amount: 23_000, method: "upi", note: "" });
    expect((await get(o.id)).paid).toBe(0);
  });
  it("is closed to the customer once the clothes are picked up", async () => {
    const o = await w.place();
    await pickUp(o.id);
    await expect(cancelOrder(w.asha, o.id, "Changed my mind")).rejects.toThrow("already with us");
    await expect(cancelOrder(w.ravi, o.id, "Not mine")).rejects.toThrow("could not be found");
  });
});

describe("one customer and another customer's things", () => {
  it("cannot pay for, review or book with them", async () => {
    const o = await w.place();
    await expect(submitUpi(w.ravi, { orderId: o.id, reference: "412356789012" })).rejects.toThrow("could not be found");
    await expect(placeOrder(w.ravi, w.booking())).rejects.toThrow("pickup address");
    await expect(reviewOrder(w.ravi, { orderId: o.id, rating: 5, staffRating: null, comment: "" })).rejects.toThrow("could not be found");
  });
});

describe("assignment", () => {
  it("assigns by itself, and tries the next person after a rejection", async () => {
    await saveSettings(w.owner, { autoAssign: true });
    const o = await w.place();
    expect((await get(o.id)).status).toBe("pickup_assigned");
    const first = await lastTask(o.id);
    const rider = first.staffId === w.sunil.actor.id ? w.sunil : w.kiran;
    const other = rider === w.sunil ? w.kiran : w.sunil;
    await answerTask(rider, first.id, false, "Bike problem");
    const second = await lastTask(o.id);
    expect(second.staffId).toBe(other.actor.id);
    await answerTask(other, second.id, false, "On leave");
    expect((await get(o.id)).status).toBe("placed");
    const told = await w.db.select().from(notifications).where(and(eq(notifications.userId, w.owner.actor.id), eq(notifications.title, `${o.number} needs a pickup person`)));
    expect(told).toHaveLength(1);
  });
  it("skips people who are off, and protects open trips", async () => {
    await saveSettings(w.owner, { autoAssign: true });
    await setAvailable(w.sunil, false);
    const o = await w.place();
    expect((await lastTask(o.id)).staffId).toBe(w.kiran.actor.id);
    await expect(setUserActive(w.owner, w.kiran.actor.id, false)).rejects.toThrow("1 open trip");
  });
  it("closes the old trip when the owner picks someone else", async () => {
    const o = await w.place();
    await assignStaff(w.owner, o.id, w.sunil.actor.id);
    const old = await lastTask(o.id);
    await assignStaff(w.owner, o.id, w.kiran.actor.id);
    await expect(answerTask(w.sunil, old.id, true)).rejects.toThrow("already closed");
  });
});

describe("booking checks", () => {
  it("refuses bad quantities, past days and quick deliveries", async () => {
    await expect(w.place({ items: [] })).rejects.toThrow("at least one service");
    await expect(w.place({ items: [{ serviceId: w.wash.id, qty: 1.5 }] })).rejects.toThrow("Check the quantity");
    await expect(w.place({ items: [{ serviceId: w.wash.id, qty: -5 }] })).rejects.toThrow("at least one service");
    await expect(w.place({ pickupDate: "2020-01-01" })).rejects.toThrow("pickup time");
    await expect(w.place({ deliveryDate: w.booking().pickupDate })).rejects.toThrow("earliest delivery");
    await expect(w.place({ points: 10 })).rejects.toThrow("0 reward points");
  });
  it("serves only the listed pincodes", async () => {
    await saveSettings(w.owner, { pincodes: ["411045"] });
    await expect(w.place()).rejects.toThrow("do not serve pincode 411001");
  });
  it("keeps the booked prices when the owner changes settings later", async () => {
    const o = await w.place();
    await saveSettings(w.owner, { deliveryFee: 9900, taxRate: 18 });
    await pickUp(o.id, 3000);
    expect((await get(o.id)).total).toBe(34_000);
    await reweigh(w.owner, o.id, (await itemsOf(o.id)).map((i) => ({ id: i.id, qty: i.unit === "kg" ? 3500 : 0 })));
    expect((await get(o.id)).total).toBe(32_000);
  });
});
