import Link from "next/link";
import { availableAction, startTripAction } from "@/actions/rider";
import { ActionButton, ToggleAction } from "@/components/forms";
import { AutoRefresh } from "@/components/order-actions";
import { mapLink } from "@/components/order-parts";
import { AnswerButtons } from "@/components/rider-parts";
import { Badge, buttonClass, ButtonLink, Empty, PageHead, Panel } from "@/components/ui";
import { fmtDay, slotLabel, today } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { oneRider, riderTrips } from "@/server/owner-read";
import { staffBalance } from "@/server/payments";
import { staffStats } from "@/server/reports";

export default async function Today() {
  const { user, db } = await page("delivery", "/rider");
  const [me, st, b, open] = await Promise.all([oneRider(db, user.id), staffStats(db, user.id), staffBalance(db, user.id), riderTrips(db, user.id, 60, 0, true)]);
  const day = today();
  const date = (t: (typeof open)[number]) => (t.t.kind === "pickup" ? { day: t.pickupDate, slot: t.pickupSlot } : { day: t.deliveryDate, slot: t.deliverySlot });
  const order = { on_way: 0, accepted: 1, assigned: 2 } as Record<string, number>;
  const mine = open.filter((t) => t.t.status !== "assigned").sort((a, z) => order[a.t.status] - order[z.t.status] || `${date(a).day}${date(a).slot}`.localeCompare(`${date(z).day}${date(z).slot}`));
  const fresh = open.filter((t) => t.t.status === "assigned");
  const place = (t: (typeof open)[number]) => <><p className="mt-2 text-lg">{t.address.line1}</p><p className="text-ink-2">{t.address.landmark && `${t.address.landmark}, `}{t.address.city} {t.address.pincode}</p></>;
  const head = (t: (typeof open)[number]) => {
    const d = date(t);
    return <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2"><Badge tone={t.t.kind === "pickup" ? "steam" : "neel"}>{t.t.kind === "pickup" ? "Pickup" : "Delivery"}</Badge>{t.express && <Badge tone="marigold">Express</Badge>}</p><p className={d.day < day ? "font-medium text-red" : "text-ink-2"}>{d.day === day ? "Today" : fmtDay(d.day)}, {slotLabel(d.slot)}</p></div>;
  };
  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHead title={`Hello, ${user.name.split(" ")[0]}`}><div className="flex items-center gap-3"><span>{me?.staff.available ? "On duty" : "Off duty"}</span><ToggleAction on={!!me?.staff.available} label="On duty" action={availableAction} /></div></PageHead>
      <dl className="neel-water mb-5 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl p-5 shadow-lift sm:grid-cols-4">
        {[["Pickups today", st.today.pickups], ["Deliveries today", st.today.deliveries], ["Earned today", rupees(st.today.earned)], ["Cash with you", rupees(b.cashInHand)]].map(([k, v]) => <div key={k}><dt className="narrow text-white/85">{k}</dt><dd className="num wide text-2xl font-semibold">{v}</dd></div>)}
      </dl>
      {fresh.length > 0 && (
        <section className="mb-6" aria-label="New trips"><h2 className="mb-3 text-xl">New for you</h2>
          <ul className="grid gap-4 lg:grid-cols-2">{fresh.map((t) => <li key={t.t.id} className="rounded-2xl border-2 border-dashed border-stitch bg-sheet p-5">{head(t)}{place(t)}<div className="mt-4"><AnswerButtons id={t.t.id} kind={t.t.kind} /></div></li>)}</ul></section>
      )}
      <section aria-label="Your trips"><h2 className="mb-3 text-xl">Your trips</h2>
        {mine.length ? (
          <ol className="grid gap-4 lg:grid-cols-2">{mine.map((t) => (
            <li key={t.t.id} className="sheet p-5">{head(t)}
              <p className="mt-2"><Link href={`/rider/tasks/${t.t.id}`} className="font-semibold text-neel-text hover:underline">{t.customer}</Link> <span className="num text-ink-2">{t.number}</span></p>{place(t)}
              <div className="mt-4 flex flex-wrap gap-2">
                {t.t.status === "accepted" ? <ActionButton action={startTripAction.bind(null, t.t.id)} success="Trip started. The customer is told." go={`/rider/tasks/${t.t.id}`}>Start trip</ActionButton> : <ButtonLink href={`/rider/tasks/${t.t.id}`}>{t.t.kind === "pickup" ? "Finish pickup" : "Finish delivery"}</ButtonLink>}
                <a className={buttonClass("soft")} target="_blank" rel="noreferrer" href={mapLink(t.address)}>Navigate</a><a className={buttonClass("soft")} href={`tel:${t.phone}`}>Call</a>
              </div></li>
          ))}</ol>
        ) : <Panel><Empty icon="scooter" title={fresh.length ? "Nothing accepted yet" : "No trips right now"}><p>{me?.staff.available ? "New trips appear here. Keep notifications on." : "You are off duty. Switch on duty to get new trips."}</p></Empty></Panel>}
      </section>
    </>
  );
}
