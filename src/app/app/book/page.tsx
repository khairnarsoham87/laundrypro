import { and, eq } from "drizzle-orm";
import { Booking } from "@/components/booking";
import { Empty, Note, PageHead } from "@/components/ui";
import { orderItems, orders } from "@/db/schema";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { getCatalog } from "@/server/catalog";
import { activePlan } from "@/server/loyalty";
import { razorpayKey } from "@/server/payments";
import { liveCoupons, myAddresses } from "@/server/read";

export default async function Book({ searchParams }: { searchParams: Promise<{ items?: string; again?: string; express?: string; coupon?: string }> }) {
  const q = await searchParams;
  const here = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
  const { user, db, settings: s } = await page("customer", `/app/book${here ? `?${here}` : ""}`);
  const [catalog, addresses, offers, member] = await Promise.all([getCatalog(db), myAddresses(db, user.id), liveCoupons(db, user.id), activePlan(db, user.id)]);
  const services = catalog.flatMap((c) => c.services);

  const items: Record<number, number> = {};
  const add = (id: number, qty: number) => { const v = services.find((x) => x.id === id); if (v && Number.isInteger(qty) && qty > 0) items[id] = Math.min(Math.max(qty, v.minQty), v.unit === "kg" ? 100_000 : 500); };
  if (q.again) {
    const old = await db.select({ id: orderItems.serviceId, qty: orderItems.qty }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).where(and(eq(orders.id, Number(q.again) || 0), eq(orders.customerId, user.id)));
    old.forEach((i) => add(i.id, i.qty));
  } else q.items?.split(",").forEach((x) => { const [id, qty] = x.split(":").map(Number); add(id, qty); });

  return (
    <>
      <PageHead title="Book a pickup" />
      {member && <Note className="mb-5">{member.plan.name} plan: {member.plan.discountPercent}% off{member.plan.freeDelivery && ", with free delivery"}.</Note>}
      {services.length === 0 ? <Empty icon="tub" title="Booking opens soon"><p>The laundry has not added services yet.</p></Empty> : (
        <Booking catalog={catalog} addresses={addresses} points={user.points} pointValue={s.pointValue} expressPercent={s.expressPercent} week={{ slots: s.slots, closedDays: s.closedDays }} upi={!!s.upiId} online={!!razorpayKey()}
          start={{ items, express: q.express === "1", coupon: (q.coupon ?? "").toUpperCase().slice(0, 20) }} offers={offers.filter((o) => o.open).map((o) => ({ code: o.code, title: `${o.title}${o.minOrder ? `, from ${rupees(o.minOrder)}` : ""}` }))} />
      )}
    </>
  );
}
