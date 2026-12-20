"use server";

import { z } from "zod";
import { getDb } from "@/db";
import { run } from "@/lib/action";
import { currentUser } from "@/lib/session";
import { cancelPlanRequest, joinPlan } from "@/server/loyalty";
import { addressInput, openTicket, removeAddress, replyTicket, saveAddress } from "@/server/manage";
import { cancelOrder, placeOrder, quote, reviewOrder } from "@/server/orders";
import { finishOnline, startOnline, submitUpi } from "@/server/payments";
import { failure } from "@/lib/action";

const id = z.number().int().positive();
const str = z.string().max(2000);
const items = z.array(z.object({ serviceId: id, qty: z.number().int().min(0) })).max(60);
const photo = z.string().max(1_400_000).optional();

/** Open to visitors too, for the price calculator on the home page. Coupons and points need a login. */
export async function quoteAction(v: { items: { serviceId: number; qty: number }[]; express: boolean; couponCode?: string; points?: number }) {
  try {
    const input = z.object({ items, express: z.boolean(), couponCode: z.string().max(30).optional(), points: z.number().int().min(0).optional() }).parse(v);
    const user = await currentUser();
    const { bill, couponError, coupon } = await quote(await getDb(), user?.id ?? 0, user?.role === "customer" ? input : { items: input.items, express: input.express });
    return { ok: true as const, data: { bill, couponError, couponTitle: coupon?.title ?? null } };
  } catch (e) { return failure(e); }
}

const booking = z.object({
  requestKey: z.string().min(8).max(80), items, express: z.boolean(), addressId: z.number({ error: "Choose a pickup address." }).int().positive("Choose a pickup address."),
  pickupDate: z.string().max(10), pickupSlot: z.string().max(5), deliveryDate: z.string().max(10), deliverySlot: z.string().max(5), notes: z.string().max(500),
  payMethod: z.enum(["cash", "upi", "online"]), couponCode: z.string().max(30), points: z.number().int().min(0),
});
export const placeOrderAction = async (v: z.input<typeof booking>) => run("customer", async (c) => ({ id: (await placeOrder(c, booking.parse(v))).id }));
export const cancelOrderAction = async (orderId: number, reason: string) => run(["customer", "owner"], (c) => cancelOrder(c, id.parse(orderId), str.parse(reason)));
export const reviewAction = async (v: { orderId: number; rating: number; staffRating: number | null; comment: string }) =>
  run("customer", (c) => reviewOrder(c, z.object({ orderId: id, rating: z.number().int(), staffRating: z.number().int().nullable(), comment: str }).parse(v)));

export const saveAddressAction = async (v: z.input<typeof addressInput>) => run("customer", (c) => saveAddress(c, v));
export const removeAddressAction = async (addressId: number) => run("customer", (c) => removeAddress(c, id.parse(addressId)));

export const submitUpiAction = async (v: { orderId?: number; membershipId?: number; reference: string; photo?: string }) =>
  run("customer", (c) => submitUpi(c, z.object({ orderId: id.optional(), membershipId: id.optional(), reference: str, photo }).parse(v)));
export const startOnlineAction = async (orderId: number) => run("customer", (c) => startOnline(c, id.parse(orderId)));
export const finishOnlineAction = async (v: { orderId: number; gatewayOrder: string; paymentId: string; signature: string }) =>
  run("customer", (c) => finishOnline(c, z.object({ orderId: id, gatewayOrder: str, paymentId: str, signature: str }).parse(v)));

export const joinPlanAction = async (planId: number) => run("customer", (c) => joinPlan(c, id.parse(planId)));
export const cancelPlanAction = async (membershipId: number) => run("customer", (c) => cancelPlanRequest(c, id.parse(membershipId)));

export const openTicketAction = async (v: { subject: string; body: string }) => run(["customer", "delivery"], (c) => openTicket(c, z.object({ subject: str, body: str }).parse(v)));
export const replyTicketAction = async (ticketId: number, body: string) => run(["customer", "delivery", "owner"], (c) => replyTicket(c, id.parse(ticketId), str.parse(body)));
