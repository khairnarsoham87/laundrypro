import { and, asc, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  addresses, counters, coupons, expenses, memberships, orderEvents, orderItems, orders, payments, plans, pointsLedger, reviews, services, staff, staffLedger, tasks, users,
  type AddressSnap, type Rates,
} from "@/db/schema";
import { earliestDelivery, pickupDays } from "@/lib/booking";
import { addDays, dayStart, today } from "@/lib/dates";
import { priceOrder } from "@/lib/pricing";
import { addDemoUser, asActor } from "./accounts";
import { UserError, type Ctx } from "./ctx";
import { joinPlan } from "./loyalty";
import { addStarterServices, openTicket } from "./manage";
import { markReady, placeOrder, startProcessing } from "./orders";
import { submitUpi } from "./payments";
import { getSettings, saveSettings } from "./settings";
import { answerTask, assignStaff, confirmPickup, startTrip } from "./tasks";

/** The same sequence every time, so the demo always looks the same. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PEOPLE = ["Asha Kulkarni", "Rohan Deshmukh", "Meera Nair", "Imran Shaikh", "Pooja Jadhav", "Vikram Rao", "Neha Gupta", "Sanjay More", "Farah Khan"];
const PLACES: [string, string, string][] = [
  ["Flat 4, Neel Residency", "Near the water tank", "411045"], ["12, Linen Lane", "", "411045"], ["B-702, Cotton Court", "Behind the school", "411007"], ["9, Indigo Society", "", "411007"],
  ["21, Weavers Row", "Opposite the park", "411045"], ["A-3, Muslin Heights", "", "411021"], ["House 18, Khadi Nagar", "Next to the bakery", "411021"], ["C-110, Silk Enclave", "", "411007"], ["5, Denim Street", "", "411045"],
];
const WORDS = ["Shirts came back crisp and on hangers.", "On time, and every sock had its pair.", "Saree looks new again. Careful work.", "Good folding. The bag smelled fresh.", "Pickup was quick and polite.", "One day late, but the clothes were very clean.", "Bedsheets came back soft and well pressed."];

/** Erases everything and writes sample data. Refuses to touch a database with a real owner. */
export async function fillDemo(db: DB) {
  const [real] = await db.select({ id: users.id }).from(users).where(and(eq(users.role, "owner"), eq(users.demo, false))).limit(1);
  if (real) throw new UserError("This database has a real owner account. Sample data would erase it.");
  await db.transaction(async (t) => { await write(t as DB); });
}

async function write(db: DB) {
  await db.execute(sql`do $$ declare names text; begin
    select string_agg(format('%I.%I', schemaname, tablename), ', ') into names from pg_tables where schemaname = 'laundry' and left(tablename, 2) <> '__';
    execute 'truncate ' || names || ' restart identity cascade'; end $$`);
  const rnd = dice(411045);
  const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
  const day = today();
  const at = (d: string, hour: number) => new Date(dayStart(d).getTime() + hour * 3_600_000);
  // Sample numbers begin with 00000, so a tap on "Call" can never reach a real person.
  const owner = await addDemoUser(db, { role: "owner", name: "Sample Owner", phone: "0000000001" });
  const as = (u: Parameters<typeof asActor>[0]): Ctx => ({ db, actor: asActor(u), outbox: [] });
  const boss = as(owner);

  await saveSettings(boss, { businessName: "LaundryPro", address: "Sample shop, Baner, Pune 411045", upiId: "demo@example", taxRate: 5, autoAssign: false });
  await addStarterServices(boss);
  await db.insert(coupons).values([
    { code: "WELCOME50", title: "₹50 off your first order", kind: "flat", value: 5000, minOrder: 20_000, startsOn: addDays(day, -60), endsOn: addDays(day, 90), perCustomer: 1, firstOrderOnly: true },
    { code: "FRESH15", title: "15% off, up to ₹120", kind: "percent", value: 15, minOrder: 30_000, maxDiscount: 12_000, startsOn: addDays(day, -20), endsOn: addDays(day, 40), perCustomer: 3 },
    { code: "SAREE20", title: "20% off this festival season", kind: "percent", value: 20, minOrder: 50_000, maxDiscount: 25_000, startsOn: addDays(day, 5), endsOn: addDays(day, 50), perCustomer: 1, usageLimit: 200 },
  ]);
  const planRows = await db.insert(plans).values([
    { name: "Single", description: "For one person's weekly wash.", price: 19_900, days: 30, discountPercent: 5, freeDelivery: true, pointsTimes: 1 },
    { name: "Family", description: "For homes that send clothes every few days.", price: 39_900, days: 30, discountPercent: 12, freeDelivery: true, pointsTimes: 2 },
    { name: "Family, yearly", description: "Twelve months for the price of nine.", price: 359_900, days: 365, discountPercent: 15, freeDelivery: true, pointsTimes: 3 },
  ]).returning();

  const riders: Awaited<ReturnType<typeof addDemoUser>>[] = [];
  for (const [name, phone, vehicle, area] of [["Sunil Pawar", "0000000011", "Scooter, sample plate 01", "411045, 411007"], ["Kiran Shinde", "0000000012", "Scooter, sample plate 02", "411021"], ["Ajay Gaikwad", "0000000013", "Cycle", "411007"]]) {
    const u = await addDemoUser(db, { role: "delivery", name, phone });
    await db.insert(staff).values({ userId: u.id, vehicle, area, perTrip: 3000 });
    riders.push(u);
  }
  const people: { user: Awaited<ReturnType<typeof addDemoUser>>; addressId: number; snap: AddressSnap }[] = [];
  for (const [i, name] of PEOPLE.entries()) {
    const user = await addDemoUser(db, { role: "customer", name, phone: `00000001${String(i).padStart(2, "0")}` });
    const [line1, landmark, pincode] = PLACES[i];
    const snap: AddressSnap = { label: "Home", line1, landmark, city: "Pune", pincode, lat: null, lng: null };
    const [a] = await db.insert(addresses).values({ userId: user.id, ...snap, isDefault: true }).returning();
    people.push({ user, addressId: a.id, snap });
  }

  /* Two months of finished orders, priced by the same rules as real ones. */
  const s = await getSettings(db);
  const list = await db.select().from(services).orderBy(asc(services.id));
  const rates: Rates = { expressPercent: s.expressPercent, deliveryFee: s.deliveryFee, freeDeliveryAbove: s.freeDeliveryAbove, taxRate: s.taxRate, pointValue: s.pointValue, memberPercent: 0, memberFreeDelivery: false, coupon: null };
  const batch = { orders: [] as (typeof orders.$inferInsert)[], items: [] as { x: number; v: Omit<typeof orderItems.$inferInsert, "orderId"> }[] };
  const meta: { who: number; placed: string; home: string; cancelled: boolean }[] = [];
  const perDay: Record<string, number> = {};
  for (let ago = 62; ago >= 3; ago--) {
    const placed = addDays(day, -ago);
    const busy = [0, 6].includes(new Date(`${placed}T00:00:00Z`).getUTCDay()) ? 3 : 1;
    for (let n = busy + Math.floor(rnd() * 2.4); n > 0; n--) {
      const who = Math.floor(rnd() * people.length);
      const chosen = [...new Set([rnd() < 0.7 ? list[rnd() < 0.5 ? 0 : 1] : pick(list), ...(rnd() < 0.6 ? [pick(list.slice(2))] : [])])];
      const cart = chosen.map((v) => ({ v, qty: v.unit === "kg" ? 2000 + Math.floor(rnd() * 14) * 250 : 1 + Math.floor(rnd() * (v.price < 5000 ? 9 : 2)) }));
      const express = rnd() < 0.12;
      const bill = priceOrder({ lines: cart.map((c) => ({ unit: c.v.unit, price: c.v.price, minQty: c.v.minQty, qty: c.qty })), express, rates });
      const cancelled = rnd() < 0.05;
      const home = addDays(placed, Math.min(ago - 1, 2));
      const key = placed.replaceAll("-", "").slice(2);
      perDay[key] = (perDay[key] ?? 0) + 1;
      batch.orders.push({
        number: `LP-${key}-${String(perDay[key]).padStart(3, "0")}`, requestKey: `sample-${batch.orders.length}`, customerId: people[who].user.id, status: cancelled ? "cancelled" : "completed", address: people[who].snap,
        pickupDate: placed, pickupSlot: "11-14", deliveryDate: home, deliverySlot: "17-20", express, payMethod: rnd() < 0.55 ? "upi" : "cash", rates, itemsTotal: bill.itemsTotal, expressFee: bill.expressFee,
        deliveryFee: bill.deliveryFee, tax: bill.tax, total: bill.total, paid: cancelled ? 0 : bill.total, weighed: !cancelled, otp: "0000", cancelReason: cancelled ? "Plans changed" : null,
        pointsEarned: cancelled ? 0 : Math.floor(bill.total / 10_000) * s.pointsPer100, createdAt: at(placed, 9 + rnd() * 2), deliveredAt: cancelled ? null : at(home, 18), completedAt: cancelled ? null : at(home, 18.1),
      });
      cart.forEach((c, i) => batch.items.push({ x: batch.orders.length - 1, v: { serviceId: c.v.id, name: c.v.name, unit: c.v.unit, price: c.v.price, minQty: c.v.minQty, qty: c.qty, actualQty: cancelled ? null : c.qty, amount: bill.lines[i] } }));
      meta.push({ who, placed, home, cancelled });
    }
  }
  const saved = await db.insert(orders).values(batch.orders).returning();
  await db.insert(orderItems).values(batch.items.map((i) => ({ orderId: saved[i.x].id, ...i.v })));
  await db.insert(counters).values(Object.entries(perDay).map(([scope, value]) => ({ name: "order", scope, value })));
  const done = saved.map((o, i) => ({ o, m: meta[i], a: pick(riders), b: pick(riders) })).filter((x) => !x.m.cancelled);
  await db.insert(orderEvents).values(saved.flatMap((o, i) => {
    const m = meta[i];
    const ev = (status: typeof o.status, note: string, when: Date) => ({ orderId: o.id, status, note, createdAt: when });
    return m.cancelled ? [ev("placed", "Order placed", o.createdAt), ev("cancelled", "Cancelled by customer: Plans changed", at(m.placed, 11))]
      : [ev("placed", "Order placed", o.createdAt), ev("picked_up", "Clothes picked up", at(m.placed, 12)), ev("processing", "Laundry started", at(m.placed, 15)), ev("ready", "Clean, folded and packed", at(m.home, 13)), ev("out_for_delivery", "On the way with the clothes", at(m.home, 17.2)), ev("delivered", "Delivered. Code checked", at(m.home, 18)), ev("completed", "Payment received. Order completed", at(m.home, 18.1))];
  }));
  const trips = await db.insert(tasks).values(done.flatMap(({ o, m, a, b }) => [
    { orderId: o.id, kind: "pickup" as const, staffId: a.id, status: "done" as const, earning: 3000, acceptedAt: at(m.placed, 11.3), doneAt: at(m.placed, 12), createdAt: at(m.placed, 11) },
    { orderId: o.id, kind: "delivery" as const, staffId: b.id, status: "done" as const, earning: 3000, cash: o.payMethod === "cash" ? o.total : 0, acceptedAt: at(m.home, 17.2), doneAt: at(m.home, 18), createdAt: at(m.home, 17) },
  ])).returning();
  await db.insert(payments).values(done.map(({ o, m, b }, i) => ({ orderId: o.id, customerId: o.customerId, method: o.payMethod, amount: o.total, status: "verified" as const, reference: o.payMethod === "upi" ? `SAMPLE${100000 + i}` : null, collectedBy: o.payMethod === "cash" ? b.id : null, note: "Sample payment", createdAt: at(m.home, 18) })));
  await db.insert(reviews).values(done.filter(() => rnd() < 0.42).map(({ o, b, m }) => {
    const rating = rnd() < 0.72 ? 5 : rnd() < 0.8 ? 4 : 3;
    return { orderId: o.id, customerId: o.customerId, staffId: b.id, rating, staffRating: Math.min(5, rating + (rnd() < 0.3 ? 1 : 0)), comment: rating === 3 ? WORDS[5] : pick(WORDS.filter((_, i) => i !== 5)), createdAt: at(m.home, 20) };
  }));
  for (const p of people) {
    const mine = done.filter((d) => d.o.customerId === p.user.id && d.o.pointsEarned > 0);
    if (!mine.length) continue;
    await db.insert(pointsLedger).values(mine.map(({ o, m }) => ({ userId: p.user.id, orderId: o.id, delta: o.pointsEarned, reason: `Earned on ${o.number}`, createdAt: at(m.home, 18.1) })));
    await db.update(users).set({ points: mine.reduce((a, d) => a + d.o.pointsEarned, 0) }).where(eq(users.id, p.user.id));
  }
  const month = addDays(day, -8);
  for (const r of riders) {
    const old = trips.filter((t) => t.staffId === r.id && t.doneAt! < dayStart(month));
    const cash = old.reduce((a, t) => a + t.cash, 0);
    const pay = old.reduce((a, t) => a + t.earning, 0);
    const rows = [cash && { kind: "handover" as const, amount: cash, note: "Weekly cash" }, pay && { kind: "payout" as const, amount: pay, note: "Paid by bank transfer" }].filter((x) => !!x);
    if (rows.length) await db.insert(staffLedger).values(rows.map((x) => ({ ...x, staffId: r.id, recordedBy: owner.id, createdAt: at(month, 19) })));
  }
  await db.insert(expenses).values(([["Detergent and softener", 390_000, 58], ["Electricity", 640_000, 52], ["Fuel", 150_000, 46], ["Packing covers", 90_000, 40], ["Fuel", 140_000, 34], ["Detergent and softener", 420_000, 29], ["Electricity", 680_000, 24], ["Packing covers", 95_000, 22], ["Fuel", 160_000, 18], ["Machine service", 250_000, 13], ["Detergent and softener", 380_000, 9], ["Fuel", 145_000, 5], ["Water tanker", 120_000, 3]] as const)
    .map(([category, amount, ago]) => ({ category, amount, spentOn: addDays(day, -ago), note: "" })));
  const firstStart = at(addDays(day, -12), 10);
  await db.insert(memberships).values({ userId: people[2].user.id, planId: planRows[1].id, status: "active", startsAt: firstStart, endsAt: new Date(firstStart.getTime() + 30 * 86_400_000), createdAt: firstStart });
  await db.insert(payments).values({ membershipId: 1, customerId: people[2].user.id, method: "upi", amount: planRows[1].price, status: "verified", reference: "SAMPLEPLAN1", note: "Family plan", createdAt: firstStart });

  /* Orders in progress, made with the real actions. */
  const [asha, rohan, meera, imran, pooja, vikram] = people;
  const [sunil, kiran] = riders;
  const when = pickupDays(s, 2);
  const book = (p: (typeof people)[number], items: [number, number][], more: Partial<Parameters<typeof placeOrder>[1]> = {}) => {
    const cart = items.map(([i, qty]) => ({ serviceId: list[i].id, qty }));
    const pickupDate = when[0];
    const slots = s.slots;
    return placeOrder(as(p.user), {
      requestKey: crypto.randomUUID(), items: cart, express: false, addressId: p.addressId, pickupDate, pickupSlot: pickupDate === day ? slots.at(-1)! : slots[1], deliverySlot: slots[2], notes: "", payMethod: "cash", couponCode: "", points: 0, ...more,
      deliveryDate: earliestDelivery(pickupDate, items.map(([i]) => list[i].hours), more.express ?? false, s),
    });
  };
  const lastTask = async (orderId: number) => (await db.select().from(tasks).where(eq(tasks.orderId, orderId)).orderBy(sql`${tasks.id} desc`).limit(1))[0];
  const accept = async (orderId: number, rider: typeof sunil, start = true) => {
    await assignStaff(boss, orderId, rider.id);
    const t = await lastTask(orderId);
    await answerTask(as(rider), t.id, true);
    if (start) await startTrip(as(rider), t.id);
    return t.id;
  };
  const collect = async (orderId: number, rider: typeof sunil, extra = 250) => {
    const taskId = await accept(orderId, rider);
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    await confirmPickup(as(rider), { taskId, photos: [], items: items.map((i) => ({ id: i.id, qty: i.unit === "kg" ? i.qty + extra : i.qty })) });
  };
  const onWay = await book(asha, [[0, 4000], [2, 5]]);
  await collect(onWay.id, sunil);
  await startProcessing(boss, onWay.id);
  await markReady(boss, onWay.id);
  await accept(onWay.id, sunil);

  const cleaning = await book(asha, [[5, 1], [6, 2]], { payMethod: "upi" });
  await collect(cleaning.id, kiran, 0);
  await startProcessing(boss, cleaning.id);

  const packed = await book(meera, [[1, 5500]]);
  await collect(packed.id, sunil);
  await startProcessing(boss, packed.id);
  await markReady(boss, packed.id);

  const picked = await book(rohan, [[0, 3000], [8, 2]], { payMethod: "upi" });
  await collect(picked.id, kiran, 500);
  await submitUpi(as(rohan.user), { orderId: picked.id, reference: "SAMPLE900001" });

  const waiting = await book(imran, [[1, 4000]], { express: true, notes: "Please call from the gate." });
  await assignStaff(boss, waiting.id, sunil.id);
  await book(pooja, [[2, 8], [3, 4]]);
  await book(vikram, [[9, 1], [0, 2500]], { notes: "Use a mild detergent." });
  await joinPlan(as(vikram.user), planRows[0].id);
  await openTicket(as(pooja.user), { subject: "Can I change my pickup time?", body: "I will be home after 6 in the evening. Is a later pickup possible?" });
}
