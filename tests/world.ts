import { sql } from "drizzle-orm";
import { openLocal, type DB } from "@/db";
import { addresses, categories, coupons, services } from "@/db/schema";
import { earliestDelivery } from "@/lib/booking";
import { addDays, today } from "@/lib/dates";
import { settingsSchema } from "@/lib/settings";
import { addStaff, asActor, createFirstOwner, register } from "@/server/accounts";
import type { Ctx } from "@/server/ctx";
import { placeOrder, type BookingInput } from "@/server/orders";
import { saveSettings } from "@/server/settings";

export const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
export const as = (db: DB, u: { id: number; name: string; role: "owner" | "customer" | "delivery" }): Ctx => ({ db, actor: asActor(u), outbox: [] });

let shared: Promise<DB> | undefined;
/** One in-memory database for each test file, emptied before every test. */
async function emptyDb() {
  const db = await (shared ??= openLocal());
  await db.execute(sql`do $$ declare names text; begin
    select string_agg(format('%I.%I', schemaname, tablename), ', ') into names from pg_tables where schemaname = 'laundry' and tablename not like '\\_\\_%';
    execute 'truncate ' || names || ' restart identity cascade'; end $$`);
  return db;
}

/** One owner, two customers, two delivery people and two services. */
export async function world() {
  const db = await emptyDb();
  const ownerUser = await createFirstOwner(db, { name: "Owner One", phone: "9000000001", password: "test-pass-1" });
  const owner = as(db, ownerUser);
  await saveSettings(owner, { taxRate: 0, deliveryFee: 4000, freeDeliveryAbove: 50_000, autoAssign: false });
  const asha = await register(db, { name: "Asha Patil", phone: "9000000002", password: "test-pass-2" });
  const ravi = await register(db, { name: "Ravi Joshi", phone: "9000000003", password: "test-pass-3" });
  const s1 = await addStaff(owner, { name: "Sunil Rider", phone: "9000000004", vehicle: "", area: "", perTrip: 3000 });
  const s2 = await addStaff(owner, { name: "Kiran Rider", phone: "9000000005", vehicle: "", area: "", perTrip: 2500 });
  const [cat] = await db.insert(categories).values({ name: "Everyday" }).returning();
  const [wash, shirt] = await db.insert(services).values([
    { categoryId: cat.id, name: "Wash and fold", unit: "kg", price: 8000, minQty: 2000, hours: 24 },
    { categoryId: cat.id, name: "Shirt, steam iron", unit: "piece", price: 1500, hours: 24 },
  ]).returning();
  const [addr] = await db.insert(addresses).values({ userId: asha.id, label: "Home", line1: "12 Lake Road", city: "Pune", pincode: "411001" }).returning();
  await db.insert(coupons).values({ code: "FRESH20", title: "20% off", kind: "percent", value: 20, minOrder: 20_000, maxDiscount: 10_000, startsOn: addDays(today(), -1), endsOn: addDays(today(), 30), usageLimit: 1 });

  const booking = (over: Partial<BookingInput> = {}): BookingInput => {
    const pickupDate = addDays(today(), 1);
    return {
      requestKey: crypto.randomUUID(), items: [{ serviceId: wash.id, qty: 3000 }, { serviceId: shirt.id, qty: 4 }], express: false, addressId: addr.id,
      pickupDate, pickupSlot: "08-11", deliveryDate: earliestDelivery(pickupDate, [24], false, settingsSchema.parse({})), deliverySlot: "11-14", notes: "", payMethod: "cash", couponCode: "", points: 0, ...over,
    };
  };
  return {
    db, owner, asha: as(db, asha), ravi: as(db, ravi), sunil: as(db, { id: s1.id, name: "Sunil Rider", role: "delivery" }), kiran: as(db, { id: s2.id, name: "Kiran Rider", role: "delivery" }),
    wash, shirt, addr, booking, staffPassword: s1.password, place: (over?: Partial<BookingInput>) => placeOrder(as(db, asha), booking(over)),
  };
}
export type World = Awaited<ReturnType<typeof world>>;
