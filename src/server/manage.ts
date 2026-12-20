import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { addresses, categories, coupons, expenses, notifications, plans, reviews, services, tickets, ticketMessages, users } from "@/db/schema";
import { isDay } from "@/lib/dates";
import { allow, log, need, notify, owners, tx, UserError, type Ctx } from "./ctx";

const text = (label: string, max: number, min = 1) => z.string().trim().min(min, `Enter ${label}.`).max(max, `Keep ${label} under ${max} letters.`);
const money = (label: string) => z.number({ error: `Enter ${label}.` }).int().min(0, `Enter ${label}.`).max(100_000_000, `Check ${label}.`);
const day = z.string().refine(isDay, "Choose a date.");
const id = z.number().int().positive().optional();

/* Services and prices */
export const serviceInput = z.object({
  id, categoryId: z.number({ error: "Choose a category." }).int().positive("Choose a category."), name: text("the service name", 60, 2), description: z.string().trim().max(240),
  unit: z.enum(["kg", "piece"]), price: money("the price").min(100, "Enter a price of at least ₹1."), minQty: z.number({ error: "Enter the smallest quantity." }).int().min(1, "Enter the smallest quantity."),
  hours: z.number({ error: "Enter the time needed." }).int().min(1, "Enter the time needed.").max(720),
});
export async function saveService(ctx: Ctx, input: z.input<typeof serviceInput>) {
  allow(ctx, "owner");
  const { id, ...v } = serviceInput.parse(input);
  if (id) need((await ctx.db.update(services).set(v).where(eq(services.id, id)).returning())[0]);
  else await ctx.db.insert(services).values(v);
  await log(ctx, id ? "Changed a service" : "Added a service", v.name, "/owner/services");
}
export async function switchService(ctx: Ctx, serviceId: number, active: boolean) {
  allow(ctx, "owner");
  const s = need((await ctx.db.update(services).set({ active }).where(eq(services.id, serviceId)).returning())[0]);
  await log(ctx, active ? "Turned a service on" : "Turned a service off", s.name, "/owner/services");
}
export async function saveCategory(ctx: Ctx, input: { id?: number; name: string; icon: string }) {
  allow(ctx, "owner");
  const { id: cid, ...v } = z.object({ id, name: text("the category name", 40, 2), icon: z.string().max(20) }).parse(input);
  if (cid) need((await ctx.db.update(categories).set(v).where(eq(categories.id, cid)).returning())[0]);
  else await ctx.db.insert(categories).values(v);
  await log(ctx, cid ? "Changed a category" : "Added a category", v.name, "/owner/services");
}
export async function removeCategory(ctx: Ctx, cid: number) {
  allow(ctx, "owner");
  const [{ n }] = await ctx.db.select({ n: count() }).from(services).where(eq(services.categoryId, cid));
  if (n) throw new UserError("Move or turn off the services in this category first.");
  await ctx.db.delete(categories).where(eq(categories.id, cid));
}

const kg = (g: number) => g * 1000;
export const STARTER: { name: string; icon: string; services: [string, string, "kg" | "piece", number, number, number][] }[] = [
  { name: "Everyday wash", icon: "tub", services: [
    ["Wash and fold", "Washed, tumble dried and folded by type.", "kg", 80, kg(2), 24],
    ["Wash and steam iron", "Washed, then steam ironed and stacked.", "kg", 120, kg(2), 48],
  ] },
  { name: "Ironing", icon: "iron", services: [
    ["Shirt or T-shirt, steam iron", "Steam ironed, on a hanger or folded.", "piece", 15, 1, 24],
    ["Trousers, steam iron", "Crease set the way you ask.", "piece", 18, 1, 24],
    ["Saree, steam iron", "Pleated and ironed on low heat.", "piece", 60, 1, 48],
  ] },
  { name: "Dry cleaning", icon: "circle", services: [
    ["Two-piece suit", "Solvent cleaned and pressed on a form.", "piece", 350, 1, 72],
    ["Silk saree", "Gentle clean with colour check first.", "piece", 280, 1, 72],
    ["Blazer or coat", "Cleaned, pressed and covered.", "piece", 240, 1, 72],
  ] },
  { name: "Home and shoes", icon: "home", services: [
    ["Double bedsheet set", "One sheet and two pillow covers.", "piece", 110, 1, 48],
    ["Blanket or quilt", "Deep wash and full dry.", "piece", 260, 1, 72],
    ["Curtain, per panel", "Dust removed, washed and ironed.", "piece", 130, 1, 72],
    ["Sports shoes", "Hand cleaned, laces washed, air dried.", "piece", 250, 1, 72],
  ] },
];
/** A common price list to begin with. The owner changes every line of it. */
export async function addStarterServices(ctx: Ctx) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const [{ n }] = await c.db.select({ n: count() }).from(services);
    if (n) throw new UserError("You already have services.");
    for (const [sort, cat] of STARTER.entries()) {
      const [row] = await c.db.insert(categories).values({ name: cat.name, icon: cat.icon, sort }).returning();
      await c.db.insert(services).values(cat.services.map(([name, description, unit, price, minQty, hours], i) => ({ categoryId: row.id, name, description, unit, price: price * 100, minQty, hours, sort: i })));
    }
    await log(c, "Added the starter price list", "", "/owner/services");
  });
}

/* Coupons, plans, expenses */
export const couponInput = z.object({
  id, code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Use 3 to 20 letters or numbers for the code."), title: text("what the customer gets", 80, 3),
  kind: z.enum(["percent", "flat"]), value: money("the discount").min(1, "Enter the discount."), minOrder: money("the smallest order"), maxDiscount: money("the largest discount").nullable(),
  startsOn: day, endsOn: day, usageLimit: z.number().int().min(1).nullable(), perCustomer: z.number({ error: "Enter uses per customer." }).int().min(1, "Enter uses per customer."), firstOrderOnly: z.boolean(),
}).refine((v) => v.endsOn >= v.startsOn, "The last day must be after the first day.").refine((v) => v.kind === "flat" || v.value <= 100, "A percentage cannot be more than 100.");
export async function saveCoupon(ctx: Ctx, input: z.input<typeof couponInput>) {
  allow(ctx, "owner");
  const { id, ...v } = couponInput.parse(input);
  const [same] = await ctx.db.select().from(coupons).where(eq(coupons.code, v.code));
  if (same && same.id !== id) throw new UserError(`The code ${v.code} is already in use.`);
  if (id) need((await ctx.db.update(coupons).set(v).where(eq(coupons.id, id)).returning())[0]);
  else await ctx.db.insert(coupons).values(v);
  await log(ctx, id ? "Changed a coupon" : "Added a coupon", v.code, "/owner/coupons");
}
export async function switchCoupon(ctx: Ctx, couponId: number, active: boolean) {
  allow(ctx, "owner");
  const c = need((await ctx.db.update(coupons).set({ active }).where(eq(coupons.id, couponId)).returning())[0]);
  await log(ctx, active ? "Turned a coupon on" : "Turned a coupon off", c.code, "/owner/coupons");
}
export const planInput = z.object({
  id, name: text("the plan name", 40, 2), description: z.string().trim().max(200), price: money("the price").min(100, "Enter a price of at least ₹1."), days: z.number({ error: "Enter the number of days." }).int().min(1, "Enter the number of days.").max(1100),
  discountPercent: z.number({ error: "Enter the discount, or 0." }).int().min(0).max(90), freeDelivery: z.boolean(), pointsTimes: z.number({ error: "Enter the points, or 1." }).int().min(1).max(10),
});
export async function savePlan(ctx: Ctx, input: z.input<typeof planInput>) {
  allow(ctx, "owner");
  const { id, ...v } = planInput.parse(input);
  if (id) need((await ctx.db.update(plans).set(v).where(eq(plans.id, id)).returning())[0]);
  else await ctx.db.insert(plans).values(v);
  await log(ctx, id ? "Changed a plan" : "Added a plan", v.name, "/owner/plans");
}
export async function switchPlan(ctx: Ctx, planId: number, active: boolean) {
  allow(ctx, "owner");
  const p = need((await ctx.db.update(plans).set({ active }).where(eq(plans.id, planId)).returning())[0]);
  await log(ctx, active ? "Turned a plan on" : "Turned a plan off", p.name, "/owner/plans");
}
export const expenseInput = z.object({ id, category: text("the type of expense", 40, 2), amount: money("the amount").min(1, "Enter the amount."), spentOn: day, note: z.string().trim().max(200) });
export async function saveExpense(ctx: Ctx, input: z.input<typeof expenseInput>) {
  allow(ctx, "owner");
  const { id, ...v } = expenseInput.parse(input);
  if (id) need((await ctx.db.update(expenses).set(v).where(eq(expenses.id, id)).returning())[0]);
  else await ctx.db.insert(expenses).values(v);
  await log(ctx, id ? "Changed an expense" : "Added an expense", `${v.category}, ₹${v.amount / 100}`, "/owner/expenses");
}
export async function removeExpense(ctx: Ctx, expenseId: number) {
  allow(ctx, "owner");
  const e = need((await ctx.db.delete(expenses).where(eq(expenses.id, expenseId)).returning())[0]);
  await log(ctx, "Deleted an expense", `${e.category}, ₹${e.amount / 100}`, "/owner/expenses");
}

/* Reviews */
export async function answerReview(ctx: Ctx, orderId: number, reply: string) {
  allow(ctx, "owner");
  const r = need((await ctx.db.update(reviews).set({ reply: text("a reply", 600, 2).parse(reply) }).where(eq(reviews.orderId, orderId)).returning())[0]);
  await notify(ctx, r.customerId, { title: "The laundry replied to your review", body: reply.trim().slice(0, 100), url: `/app/orders/${orderId}` });
}
export async function showReview(ctx: Ctx, orderId: number, visible: boolean) {
  allow(ctx, "owner");
  await ctx.db.update(reviews).set({ visible }).where(eq(reviews.orderId, orderId));
}

/* Addresses */
export const addressInput = z.object({
  id, label: text("a name such as Home or Office", 30), line1: text("the flat, building and street", 160, 5), landmark: z.string().trim().max(120), city: text("the city", 60, 2),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "A pincode has 6 digits."), isDefault: z.boolean(),
  lat: z.string().regex(/^-?\d{1,3}(\.\d+)?$/).nullable(), lng: z.string().regex(/^-?\d{1,3}(\.\d+)?$/).nullable(),
});
export async function saveAddress(ctx: Ctx, input: z.input<typeof addressInput>) {
  allow(ctx, "customer");
  const { id, ...v } = addressInput.parse(input);
  return tx(ctx, async (c) => {
    const mine = await c.db.select().from(addresses).where(and(eq(addresses.userId, c.actor.id), eq(addresses.archived, false)));
    const isDefault = v.isDefault || mine.filter((a) => a.id !== id).length === 0;
    if (isDefault) await c.db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, c.actor.id));
    const [row] = id
      ? await c.db.update(addresses).set({ ...v, isDefault }).where(and(eq(addresses.id, id), eq(addresses.userId, c.actor.id))).returning()
      : await c.db.insert(addresses).values({ ...v, isDefault, userId: c.actor.id }).returning();
    return need(row).id;
  });
}
/** Hidden, not deleted. Past orders keep their own copy of the address. */
export async function removeAddress(ctx: Ctx, addressId: number) {
  allow(ctx, "customer");
  need((await ctx.db.update(addresses).set({ archived: true, isDefault: false }).where(and(eq(addresses.id, addressId), eq(addresses.userId, ctx.actor.id))).returning())[0]);
}

/* Support */
export async function openTicket(ctx: Ctx, v: { subject: string; body: string; orderId?: number }) {
  allow(ctx, "customer", "delivery");
  const subject = text("a subject", 100, 3).parse(v.subject);
  const body = text("your message", 2000, 5).parse(v.body);
  return tx(ctx, async (c) => {
    const [t] = await c.db.insert(tickets).values({ userId: c.actor.id, subject, orderId: v.orderId }).returning();
    await c.db.insert(ticketMessages).values({ ticketId: t.id, senderId: c.actor.id, body });
    await notify(c, await owners(c), { title: "New support message", body: `${c.actor.name}: ${subject}`, url: `/owner/support/${t.id}` });
    return t.id;
  });
}
export async function replyTicket(ctx: Ctx, ticketId: number, message: string) {
  const body = text("your message", 2000, 1).parse(message);
  await tx(ctx, async (c) => {
    const [found] = await c.db.select().from(tickets).where(eq(tickets.id, ticketId));
    const t = need(found);
    const [person] = await c.db.select({ role: users.role }).from(users).where(eq(users.id, t.userId));
    const owner = c.actor.role === "owner";
    if (!owner && t.userId !== c.actor.id) need(null);
    await c.db.insert(ticketMessages).values({ ticketId, senderId: c.actor.id, body });
    await c.db.update(tickets).set({ status: owner ? "answered" : "open", updatedAt: new Date() }).where(eq(tickets.id, ticketId));
    if (owner) await notify(c, t.userId, { title: "The laundry replied", body: body.slice(0, 100), url: `/${person.role === "delivery" ? "rider" : "app"}/help/${t.id}` });
    else await notify(c, await owners(c), { title: `${c.actor.name} replied`, body: body.slice(0, 100), url: `/owner/support/${t.id}` });
  });
}
export async function closeTicket(ctx: Ctx, ticketId: number) {
  allow(ctx, "owner");
  need((await ctx.db.update(tickets).set({ status: "closed", updatedAt: new Date() }).where(eq(tickets.id, ticketId)).returning())[0]);
}

export const readAll = (ctx: Ctx) =>
  ctx.db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, ctx.actor.id), isNull(notifications.readAt)));
