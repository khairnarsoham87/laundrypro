import type { CSSProperties } from "react";
import { DemoButtons } from "@/components/auth-forms";
import { Care } from "@/components/care";
import { Estimator } from "@/components/estimator";
import { RateCard } from "@/components/rate-card";
import { Site } from "@/components/site";
import { Badge, ButtonLink, Empty, Stars } from "@/components/ui";
import { getDb } from "@/db";
import { earliestDelivery, pickupDays } from "@/lib/booking";
import { addDays, today, weekday } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { isDemo, loadSettings } from "@/lib/session";
import { STAGES } from "@/lib/status";
import { hasOwner } from "@/server/accounts";
import { getCatalog, getPlans, getReviews } from "@/server/catalog";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STEP_TEXT: Record<string, string> = {
  placed: "Choose services, a time and an address. You see the price before you book.",
  picked: "Our delivery person weighs the clothes at your door and takes a photo.",
  clean: "Clothes are sorted by colour and fabric, then washed, ironed or dry cleaned.",
  ready: "Folded, checked against the count, and packed with your tag.",
  way: "Follow the trip on your phone.",
  done: "Share your 4-digit code only when you have the clothes. Then pay.",
};
/** left, top, width, colour, where it starts from, strength */
const DROPS: [string, string, string, string, string, string, number][] = [
  ["-6%", "-20%", "62%", "#5d83ff", "40vw", "30vh", 0.55], ["44%", "28%", "58%", "#0c1a5c", "10vw", "-6vh", 0.8],
  ["58%", "-34%", "54%", "#7aa0ff", "-8vw", "40vh", 0.5], ["12%", "46%", "46%", "#2b50e0", "26vw", "-30vh", 0.8],
];

export default async function Home() {
  const db = await getDb();
  const [s, catalog, plans, reviews, ready] = await Promise.all([loadSettings(), getCatalog(db), getPlans(db), getReviews(db), hasOwner(db)]);
  const pickup = pickupDays(s, 1)[0] ?? addDays(today(), 1);
  const picks = catalog.map((c) => ({ ...c.services[0], icon: c.icon })).slice(0, 4);
  const back = earliestDelivery(pickup, [24], false, s);
  const dayName = (d: string) => (d === today() ? "today" : DAYS[weekday(d)]);

  return (
    <Site>
      <section className="neel-water relative isolate overflow-hidden">
        {/* One drop of neel spreading in water */}
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          {DROPS.map(([left, top, width, background, x, y, o], i) => (
            <span key={i} className="drop absolute aspect-square rounded-full blur-3xl" style={{ left, top, width, background, "--x": x, "--y": y, "--o": o, animationDelay: `${i * 90}ms` } as CSSProperties} />
          ))}
        </div>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] md:py-20">
          <div>
            <h1 className="wide text-[2.6rem] leading-[1.04] font-semibold sm:text-6xl md:text-5xl lg:text-[4.1rem]">Picked up {dayName(pickup)}. Back by {dayName(back)}.</h1>
            <p className="mt-5 max-w-lg text-xl text-white/90">We collect your laundry, clean it, and bring it back folded. You follow every step, and pay when it is home.</p>
            <div className="mt-7 flex flex-wrap gap-3"><ButtonLink look="white" href="/app/book">Book a pickup</ButtonLink><ButtonLink look="ghost" href="/services" className="border border-white/50 text-white! hover:bg-white/15!">See all prices</ButtonLink></div>
            {isDemo() && <div className="mt-8 max-w-md rounded-2xl border border-white/25 bg-white/10 p-4 backdrop-blur-sm"><p className="mb-3 font-medium">Try the demo. No password needed.</p><DemoButtons dark /></div>}
          </div>
          <div className="flex justify-center md:justify-end">
            {picks.length ? (
              <Estimator services={picks} pickup={pickup} week={{ slots: s.slots, closedDays: s.closedDays }}
                rates={{ expressPercent: s.expressPercent, deliveryFee: s.deliveryFee, freeDeliveryAbove: s.freeDeliveryAbove, taxRate: s.taxRate, pointValue: s.pointValue, memberPercent: 0, memberFreeDelivery: false, coupon: null }} />
            ) : (
              <div className="sheet w-full max-w-md text-ink">
                <Empty icon="tub" title={ready ? "Prices are coming soon" : "Set up your laundry"}>
                  <p>{ready ? "The owner has not added services yet." : "Create the owner account, then add your services and prices."}</p>
                  {!ready && <ButtonLink href="/setup">Create owner account</ButtonLink>}
                </Empty>
              </div>
            )}
          </div>
        </div>
      </section>

      {catalog.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h2 className="wide text-3xl">The rate card</h2><p className="text-ink-2">{s.freeDeliveryAbove > 0 && `Free pickup and delivery from ${rupees(s.freeDeliveryAbove)}`}</p></div>
          <RateCard catalog={catalog} limit={3} />
        </section>
      )}

      <section id="how" className="scroll-mt-16 border-y border-line bg-sheet">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="wide mb-8 text-3xl">What happens to your clothes</h2>
          <ol className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {STAGES.map((st) => (
              <li key={st.key} className="flex gap-4">
                <span className="grid size-13 shrink-0 place-items-center rounded-t-2xl rounded-b-md border-2 border-dashed border-stitch text-neel-text"><Care name={st.icon} className="size-7" /></span>
                <div><h3 className="text-lg">{st.label}</h3><p className="text-ink-2">{STEP_TEXT[st.key]}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {(plans.length > 0 || reviews.list.length > 0) && (
        <section className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-2">
          {plans.length > 0 && (
            <div>
              <h2 className="wide mb-5 text-3xl">Plans for every week</h2>
              <ul className="divide-y divide-line border-y border-line">
                {plans.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
                    <div className="min-w-0"><h3 className="text-lg">{p.name}</h3><p className="text-ink-2">{[p.discountPercent && `${p.discountPercent}% off every order`, p.freeDelivery && "free delivery", p.pointsTimes > 1 && `${p.pointsTimes} times the points`].filter(Boolean).join(", ")}</p></div>
                    <p className="num text-right"><span className="text-xl font-semibold">{rupees(p.price)}</span> <span className="text-ink-2">for {p.days} days</span></p>
                  </li>
                ))}
              </ul>
              <ButtonLink look="soft" href="/app/plans" className="mt-5">Choose a plan</ButtonLink>
            </div>
          )}
          {reviews.list.length > 0 && (
            <div>
              <div className="mb-5 flex flex-wrap items-center gap-3"><h2 className="wide text-3xl">From our customers</h2>{reviews.avg !== null && <Badge tone="marigold">{reviews.avg.toFixed(1)} from {reviews.n} {reviews.n === 1 ? "review" : "reviews"}</Badge>}</div>
              <ul className="space-y-6">{reviews.list.map((r) => <li key={r.id} className="border-l-2 border-dashed border-stitch pl-5"><Stars value={r.rating} /><p className="mt-1 text-lg">{r.comment}</p><p className="text-ink-2">{r.name}</p></li>)}</ul>
            </div>
          )}
        </section>
      )}
    </Site>
  );
}
