import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { memberships, orders, payments, plans, staffLedger, tasks, users, type PayMethod } from "@/db/schema";
import { rupees } from "@/lib/money";
import { payState } from "@/lib/status";
import { allow, event, lockOrder, log, need, notify, owners, tx, UserError, type Ctx } from "./ctx";
import { startMembership } from "./loyalty";
import { settle } from "./orders";
import { savePhoto } from "./photos";

const isDuplicate = (e: unknown): boolean => {
  const x = e as { code?: string; cause?: unknown } | undefined;
  return x?.code === "23505" || (x?.cause ? isDuplicate(x.cause) : false);
};
const cleanRef = (v: string) => {
  const r = v.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8,35}$/.test(r)) throw new UserError("Enter the UPI reference number from your payment app. It has 12 digits.");
  return r;
};

async function lockMembership(c: Ctx, id = 0) {
  const [row] = await c.db.select({ m: memberships, plan: plans }).from(memberships).innerJoin(plans, eq(plans.id, memberships.planId)).where(eq(memberships.id, id)).for("update");
  return need(row);
}

/** What is to be paid, for an order or a membership of this customer. */
async function target(c: Ctx, v: { orderId?: number; membershipId?: number }) {
  if (v.orderId) {
    const o = await lockOrder(c, v.orderId);
    if (o.customerId !== c.actor.id) need(null);
    return { due: payState(o).due, title: o.number, orderId: o.id, membershipId: undefined };
  }
  const { m, plan } = await lockMembership(c, v.membershipId);
  if (m.userId !== c.actor.id) need(null);
  return { due: m.status === "pending" ? plan.price : 0, title: plan.name, orderId: undefined, membershipId: m.id };
}

/** The customer says they paid by UPI. It counts only after the owner finds the money in the bank. */
export async function submitUpi(ctx: Ctx, v: { orderId?: number; membershipId?: number; reference: string; photo?: string }) {
  allow(ctx, "customer");
  const reference = cleanRef(v.reference);
  try {
    await tx(ctx, async (c) => {
      const t = await target(c, v);
      if (t.due <= 0) throw new UserError("There is nothing to pay here.");
      const which = t.orderId ? eq(payments.orderId, t.orderId) : eq(payments.membershipId, t.membershipId!);
      const waiting = await c.db.select({ id: payments.id }).from(payments).where(and(which, eq(payments.status, "submitted")));
      if (waiting.length) throw new UserError("Your payment is already being checked.");
      if (v.photo && t.orderId) await savePhoto(c, v.photo, "payment", t.orderId);
      await c.db.insert(payments).values({ orderId: t.orderId, membershipId: t.membershipId, customerId: c.actor.id, method: "upi", amount: t.due, status: "submitted", reference });
      if (t.orderId) await event(c, t.orderId, `UPI payment of ${rupees(t.due)} sent for checking`);
      await notify(c, await owners(c), { title: "Check a UPI payment", body: `${rupees(t.due)} from ${c.actor.name} for ${t.title}`, url: "/owner/payments" });
    });
  } catch (e) {
    if (isDuplicate(e)) throw new UserError("This reference number was already used. Check the number in your payment app.");
    throw e;
  }
}

export async function checkPayment(ctx: Ctx, paymentId: number, ok: boolean, note = "") {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    // A rejected reference is released, so the customer can send the same number again after a mix-up.
    const [row] = await c.db.update(payments).set({
      status: ok ? "verified" : "rejected", verifiedBy: c.actor.id, note: note.trim().slice(0, 200),
      ...(ok ? {} : { reference: sql`${payments.reference} || '-rejected-' || ${payments.id}` }),
    }).where(and(eq(payments.id, paymentId), eq(payments.status, "submitted"))).returning();
    const p = need(row, "This payment was already checked.");
    const sorry = { title: "We could not find your payment", body: note.trim() || "Check the reference number and send it again." };
    if (p.orderId) {
      const o = await lockOrder(c, p.orderId);
      const url = `/app/orders/${o.id}`;
      await event(c, o.id, ok ? `Payment of ${rupees(p.amount)} confirmed` : `Payment of ${rupees(p.amount)} was not found`);
      await notify(c, o.customerId, ok ? { title: "Payment confirmed", body: `${rupees(p.amount)} for ${o.number}`, url } : { ...sorry, url });
      if (ok) await settle(c, o.id);
    } else if (p.membershipId) {
      if (ok) await startMembership(c, p.membershipId);
      else await notify(c, p.customerId, { ...sorry, url: "/app/plans" });
    }
    await log(c, ok ? "Confirmed a payment" : "Rejected a payment", `${rupees(p.amount)}, ${p.method}`, "/owner/payments");
  });
}

export async function recordPayment(ctx: Ctx, v: { orderId?: number; membershipId?: number; amount?: number; method: PayMethod }) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    if (v.orderId) {
      const o = await lockOrder(c, v.orderId);
      const { due } = payState(o);
      const amount = v.amount ?? due;
      if (!Number.isInteger(amount) || amount <= 0 || amount > due) throw new UserError(due ? `Enter an amount up to ${rupees(due)}.` : "Nothing is due on this order.");
      await c.db.insert(payments).values({ orderId: o.id, customerId: o.customerId, method: v.method, amount, status: "verified", verifiedBy: c.actor.id, note: "Recorded by owner" });
      await event(c, o.id, `Payment of ${rupees(amount)} received`);
      await settle(c, o.id);
      await log(c, "Recorded a payment", `${rupees(amount)} for ${o.number}`, `/owner/orders/${o.id}`);
      return;
    }
    const { m, plan } = await lockMembership(c, v.membershipId);
    if (m.status !== "pending") throw new UserError("This plan request is already closed.");
    await c.db.insert(payments).values({ membershipId: m.id, customerId: m.userId, method: v.method, amount: plan.price, status: "verified", verifiedBy: c.actor.id, note: `${plan.name} plan` });
    await startMembership(c, m.id);
  });
}

/** Writes down a refund the owner has already sent. It does not move money by itself. */
export async function recordRefund(ctx: Ctx, v: { orderId: number; amount: number; method: PayMethod; note: string }) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, v.orderId);
    const { refund } = payState(o);
    if (!Number.isInteger(v.amount) || v.amount <= 0 || v.amount > refund) throw new UserError(refund ? `Enter an amount up to ${rupees(refund)}.` : "No refund is due on this order.");
    await c.db.insert(payments).values({ orderId: o.id, customerId: o.customerId, kind: "refund", method: v.method, amount: v.amount, status: "verified", verifiedBy: c.actor.id, note: v.note.trim().slice(0, 100) });
    await event(c, o.id, `Refund of ${rupees(v.amount)} sent`);
    await settle(c, o.id);
    await notify(c, o.customerId, { title: `Refund of ${rupees(v.amount)} sent`, body: `For order ${o.number}.`, url: `/app/orders/${o.id}` });
    await log(c, "Recorded a refund", `${rupees(v.amount)} for ${o.number}`, `/owner/orders/${o.id}`);
  });
}

export async function staffBalance(db: DB, staffId: number) {
  const [t] = await db.select({ cash: sql<number>`coalesce(sum(${tasks.cash}), 0)::int`, earned: sql<number>`coalesce(sum(${tasks.earning}), 0)::int` })
    .from(tasks).where(and(eq(tasks.staffId, staffId), eq(tasks.status, "done")));
  const rows = await db.select({ kind: staffLedger.kind, sum: sql<number>`sum(${staffLedger.amount})::int` }).from(staffLedger).where(eq(staffLedger.staffId, staffId)).groupBy(staffLedger.kind);
  const sum = (k: string) => rows.find((r) => r.kind === k)?.sum ?? 0;
  return { cashInHand: t.cash - sum("handover"), earningsDue: t.earned - sum("payout"), earned: t.earned };
}

export async function staffMoney(ctx: Ctx, v: { staffId: number; kind: "handover" | "payout"; amount: number; note: string }) {
  allow(ctx, "owner");
  if (!Number.isInteger(v.amount) || v.amount <= 0) throw new UserError("Enter the amount.");
  await tx(ctx, async (c) => {
    const [found] = await c.db.select().from(users).where(and(eq(users.id, v.staffId), eq(users.role, "delivery"))).for("update");
    const u = need(found);
    const b = await staffBalance(c.db, v.staffId);
    const max = v.kind === "handover" ? b.cashInHand : b.earningsDue;
    if (v.amount > max) throw new UserError(max ? `The most you can record is ${rupees(max)}.` : "Nothing is pending for this person.");
    await c.db.insert(staffLedger).values({ ...v, note: v.note.trim().slice(0, 200), recordedBy: c.actor.id });
    await notify(c, v.staffId, { title: v.kind === "handover" ? `Cash handover of ${rupees(v.amount)} recorded` : `You were paid ${rupees(v.amount)}`, body: v.note.trim() || "See your earnings page.", url: "/rider/earnings" });
    await log(c, v.kind === "handover" ? "Received cash from staff" : "Paid staff earnings", `${u.name}, ${rupees(v.amount)}`, `/owner/staff/${u.id}`);
  });
}

/* Razorpay. Active only when both keys are set. */
export const razorpayKey = () => (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_ID : null);

export function signed(text: string, signature: string, secret: string) {
  const want = createHmac("sha256", secret).update(text).digest("hex");
  return want.length === signature.length && timingSafeEqual(Buffer.from(want), Buffer.from(signature));
}

async function razorpay<T>(path: string, body?: unknown): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method: body ? "POST" : "GET", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new UserError("The payment service did not answer. Try again, or pay by UPI or cash.");
  return res.json();
}
export async function startOnline(ctx: Ctx, orderId: number) {
  allow(ctx, "customer");
  const key = need(razorpayKey(), "Online payment is not set up yet.");
  const [found] = await ctx.db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.customerId, ctx.actor.id)));
  const o = need(found);
  const { due } = payState(o);
  if (due <= 0) throw new UserError("There is nothing to pay here.");
  const rp = await razorpay<{ id: string }>("orders", { amount: due, currency: "INR", receipt: o.number, notes: { order: String(o.id) } });
  return { key, gatewayOrder: rp.id, amount: due, number: o.number };
}
/** Trusts only the signature and what Razorpay itself reports, never an amount sent by the browser. */
export async function finishOnline(ctx: Ctx, v: { orderId: number; gatewayOrder: string; paymentId: string; signature: string }) {
  allow(ctx, "customer");
  if (!razorpayKey() || !signed(`${v.gatewayOrder}|${v.paymentId}`, v.signature, process.env.RAZORPAY_KEY_SECRET!)) throw new UserError("The payment could not be confirmed. If money left your account, contact support.");
  const p = await razorpay<{ amount: number; status: string; order_id: string }>(`payments/${encodeURIComponent(v.paymentId)}`);
  const g = await razorpay<{ notes: { order?: string } }>(`orders/${encodeURIComponent(v.gatewayOrder)}`);
  if (p.order_id !== v.gatewayOrder || g.notes.order !== String(v.orderId) || p.status !== "captured") throw new UserError("The payment is not finished yet. Open this order again in a minute.");
  await tx(ctx, async (c) => {
    const o = await lockOrder(c, v.orderId);
    if (o.customerId !== c.actor.id) need(null);
    const [row] = await c.db.insert(payments).values({ orderId: o.id, customerId: o.customerId, method: "online", amount: p.amount, status: "verified", reference: v.paymentId, note: "Razorpay" }).onConflictDoNothing().returning();
    if (!row) return;
    await event(c, o.id, `Online payment of ${rupees(p.amount)} received`);
    await settle(c, o.id);
    await notify(c, await owners(c), { title: `${rupees(p.amount)} paid online`, body: o.number, url: `/owner/orders/${o.id}` });
  });
}
