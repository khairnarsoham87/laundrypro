"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@/db/schema";
import { run } from "@/lib/action";
import { isDemo } from "@/lib/session";
import type { Settings } from "@/lib/settings";
import { addStaff, resetPassword, updateStaff } from "@/server/accounts";
import { UserError, type Ctx } from "@/server/ctx";
import { fillDemo } from "@/server/demo";
import * as m from "@/server/manage";
import { issueOtp, markReady, reweigh, startProcessing } from "@/server/orders";
import { checkPayment, recordPayment, recordRefund, staffMoney } from "@/server/payments";
import { saveSettings } from "@/server/settings";
import { assignStaff, setUserActive } from "@/server/tasks";

const id = z.number().int().positive();
const str = z.string().max(2000);
const method = z.enum(["cash", "upi", "online"]);
const rupee = (label: string) => z.number({ error: `Enter ${label}.` }).int();
const own = <T>(work: (c: Ctx) => Promise<T>) => run("owner", work);

/* Orders */
export const assignAction = async (orderId: number, staffId: number | "auto") => own((c) => assignStaff(c, id.parse(orderId), z.union([id, z.literal("auto")]).parse(staffId)));
export const startAction = async (orderId: number) => own((c) => startProcessing(c, id.parse(orderId)));
export const readyAction = async (orderId: number) => own((c) => markReady(c, id.parse(orderId)));
export const newCodeAction = async (orderId: number) => own((c) => issueOtp(c, id.parse(orderId)));
export const reweighAction = async (orderId: number, items: { id: number; qty: number }[]) =>
  own((c) => reweigh(c, id.parse(orderId), z.array(z.object({ id, qty: z.number({ error: "Enter the weight or count." }).int().min(0) })).parse(items)));

/* Money */
export const checkPaymentAction = async (paymentId: number, ok: boolean, note: string) => own((c) => checkPayment(c, id.parse(paymentId), z.boolean().parse(ok), str.parse(note)));
export const recordPaymentAction = async (v: { orderId?: number; membershipId?: number; amount?: number; method: "cash" | "upi" | "online" }) =>
  own((c) => recordPayment(c, z.object({ orderId: id.optional(), membershipId: id.optional(), amount: rupee("the amount").optional(), method }).parse(v)));
export const refundAction = async (v: { orderId: number; amount: number; method: "cash" | "upi" | "online"; note: string }) =>
  own((c) => recordRefund(c, z.object({ orderId: id, amount: rupee("the amount"), method, note: str }).parse(v)));
export const staffMoneyAction = async (v: { staffId: number; kind: "handover" | "payout"; amount: number; note: string }) =>
  own((c) => staffMoney(c, z.object({ staffId: id, kind: z.enum(["handover", "payout"]), amount: rupee("the amount"), note: str }).parse(v)));
export const saveExpenseAction = async (v: z.input<typeof m.expenseInput>) => own((c) => m.saveExpense(c, v));
export const removeExpenseAction = async (expenseId: number) => own((c) => m.removeExpense(c, id.parse(expenseId)));

/* People */
const person = { name: str.trim().min(2, "Enter the full name."), vehicle: str, area: str, perTrip: rupee("the pay for each trip").min(0) };
export const addStaffAction = async (v: { name: string; phone: string; vehicle: string; area: string; perTrip: number }) => own((c) => addStaff(c, z.object({ ...person, phone: str }).parse(v)));
export const updateStaffAction = async (v: { id: number; name: string; vehicle: string; area: string; perTrip: number }) =>
  own((c) => { const { id: sid, ...rest } = z.object({ id, ...person }).parse(v); return updateStaff(c, sid, rest); });
export const resetPasswordAction = async (userId: number) => own((c) => resetPassword(c, id.parse(userId)));
export const userActiveAction = async (userId: number, on: boolean) => own(async (c) => {
  const [u] = await c.db.select({ demo: users.demo }).from(users).where(eq(users.id, id.parse(userId)));
  if (u?.demo) throw new UserError("Sample accounts stay on, so that others can try the demo.");
  return setUserActive(c, userId, z.boolean().parse(on));
});

/* Catalogue, offers and plans */
export const saveServiceAction = async (v: z.input<typeof m.serviceInput> & { minKg?: number | null; minPieces?: number | null; category?: string }) =>
  own((c) => m.saveService(c, { ...v, categoryId: Number(v.category ?? v.categoryId), minQty: (v.unit === "kg" ? v.minKg : v.minPieces) ?? (v.unit === "kg" ? 1000 : 1) }));
export const switchServiceAction = async (sid: number, on: boolean) => own((c) => m.switchService(c, id.parse(sid), z.boolean().parse(on)));
export const saveCategoryAction = async (v: { id?: number; name: string; icon: string }) => own((c) => m.saveCategory(c, v));
export const removeCategoryAction = async (cid: number) => own((c) => m.removeCategory(c, id.parse(cid)));
export const starterAction = async () => own((c) => m.addStarterServices(c));
export const saveCouponAction = async (v: z.input<typeof m.couponInput> & { percent?: number | null; flat?: number | null }) =>
  own((c) => m.saveCoupon(c, { ...v, value: (v.kind === "percent" ? v.percent : v.flat) ?? 0 }));
export const switchCouponAction = async (cid: number, on: boolean) => own((c) => m.switchCoupon(c, id.parse(cid), z.boolean().parse(on)));
export const savePlanAction = async (v: z.input<typeof m.planInput>) => own((c) => m.savePlan(c, v));
export const switchPlanAction = async (pid: number, on: boolean) => own((c) => m.switchPlan(c, id.parse(pid), z.boolean().parse(on)));

/* Reviews and support */
export const answerReviewAction = async (v: { orderId: number; reply: string }) => own((c) => m.answerReview(c, id.parse(v.orderId), str.parse(v.reply)));
export const showReviewAction = async (orderId: number, on: boolean) => own((c) => m.showReview(c, id.parse(orderId), z.boolean().parse(on)));
export const closeTicketAction = async (ticketId: number) => own((c) => m.closeTicket(c, id.parse(ticketId)));

/* Settings */
export const saveSettingsAction = async (v: Partial<Settings> & { pincodeText?: string }) =>
  own((c) => {
    const { pincodeText, ...rest } = v;
    return saveSettings(c, pincodeText === undefined ? rest : { ...rest, pincodes: pincodeText.split(/[\s,]+/).filter(Boolean) });
  });
export const resetDemoAction = async () => own(async (c) => {
  if (!isDemo()) throw new UserError("This works only on the demo site.");
  await fillDemo(c.db);
});
