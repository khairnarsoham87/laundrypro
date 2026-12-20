import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import Link from "next/link";
import { OrderRow, StageLine } from "@/components/order-parts";
import { ButtonLink, Empty, PageHead, Panel, StatusBadge } from "@/components/ui";
import { orders } from "@/db/schema";
import { fmtDate, fmtDay, hourNow, slotLabel } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { OPEN_STATUSES, payState } from "@/lib/status";
import { activePlan } from "@/server/loyalty";
import { liveCoupons } from "@/server/read";

export default async function Home() {
  const { user, db, settings } = await page("customer", "/app");
  const [open, past, plan, offers] = await Promise.all([
    db.select().from(orders).where(and(eq(orders.customerId, user.id), inArray(orders.status, OPEN_STATUSES))).orderBy(desc(orders.id)).limit(10),
    db.select().from(orders).where(and(eq(orders.customerId, user.id), notInArray(orders.status, OPEN_STATUSES))).orderBy(desc(orders.id)).limit(4),
    activePlan(db, user.id), liveCoupons(db, user.id),
  ]);
  const h = hourNow();
  const offer = offers.find((o) => o.open);
  return (
    <>
      <PageHead title={`Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, ${user.name.split(" ")[0]}`}><ButtonLink href="/app/book">Book a pickup</ButtonLink></PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-5">
          {open.length === 0 && (
            <Panel><Empty icon="bag" title={past.length ? "Nothing is with us right now" : "Your first pickup is a minute away"}><p>{past.length ? "Book a pickup and follow it here." : "Choose your clothes, a time and an address."}</p><ButtonLink href="/app/book">Book a pickup</ButtonLink></Empty></Panel>
          )}
          {open.map((o) => {
            const { due } = payState(o);
            return (
              <Panel key={o.id}>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="num text-xl"><Link href={`/app/orders/${o.id}`} className="hover:underline">{o.number}</Link></h2>
                    <p className="text-ink-2">{o.weighed ? `Delivery ${fmtDay(o.deliveryDate)}, ${slotLabel(o.deliverySlot)}` : `Pickup ${fmtDay(o.pickupDate)}, ${slotLabel(o.pickupSlot)}`}</p></div>
                  <StatusBadge status={o.status} customer />
                </div>
                <StageLine status={o.status} />
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <p className="num"><span className="text-ink-2">{o.weighed ? "Final bill" : "Estimate"}</span> <span className="font-semibold">{rupees(o.total)}</span></p>
                  <div className="flex gap-2">{due > 0 && o.weighed && <ButtonLink href={`/app/orders/${o.id}`}>Pay {rupees(due)}</ButtonLink>}<ButtonLink look="soft" href={`/app/orders/${o.id}`}>Follow order</ButtonLink></div>
                </div>
              </Panel>
            );
          })}
          {past.length > 0 && <Panel title="Earlier orders" action={<Link className="text-neel-text hover:underline" href="/app/orders?show=past">See all</Link>}><ul className="divide-y divide-line">{past.map((o) => <OrderRow key={o.id} order={o} href={`/app/orders/${o.id}`} />)}</ul></Panel>}
        </div>
        <div className="grid gap-5">
          <Panel title="Reward points" action={<Link className="text-neel-text hover:underline" href="/app/rewards">Details</Link>}><p className="num wide text-4xl font-semibold">{user.points}</p>{settings.pointValue > 0 && <p className="text-ink-2">worth {rupees(user.points * settings.pointValue)} on your next order</p>}</Panel>
          {offer && (
            <div className="rounded-2xl border-2 border-dashed border-stitch bg-stitch-soft p-5 text-stitch-text"><p className="wide text-xl font-semibold">{offer.code}</p><p className="mb-3">{offer.title}</p><ButtonLink look="line" href={`/app/book?coupon=${offer.code}`}>Use this offer</ButtonLink></div>
          )}
          <Panel title={plan ? plan.plan.name : "Membership"}>
            {plan ? <p className="text-ink-2">{plan.plan.discountPercent}% off{plan.plan.freeDelivery && " and free delivery"}, until {fmtDate(plan.membership.endsAt!)}.</p> : <><p className="mb-3 text-ink-2">Regular washing costs less with a plan.</p><ButtonLink look="soft" href="/app/plans">See plans</ButtonLink></>}
          </Panel>
        </div>
      </div>
    </>
  );
}
