import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { starterAction } from "@/actions/owner";
import { Care } from "@/components/care";
import { BarList, TrendChart } from "@/components/charts";
import { ActionButton } from "@/components/forms";
import { Badge, ButtonLink, Empty, PageHead, Panel, StatusBadge } from "@/components/ui";
import { orders, services, users } from "@/db/schema";
import { fmtDay, today } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { STAGES, STATUS } from "@/lib/status";
import { dashboard, readRange, report } from "@/server/reports";

/** How this number moved against the 30 days before. */
function Change({ now, before, badWhenUp }: { now: number; before: number; badWhenUp?: boolean }) {
  if (!before) return <span className="text-ink-2">No earlier data</span>;
  const p = Math.round(((now - before) / before) * 100);
  if (p === 0) return <span className="text-ink-2">Same as before</span>;
  return <span className={(p > 0) === !badWhenUp ? "text-green" : "text-red"}>{p > 0 ? "Up" : "Down"} {Math.abs(p)}%</span>;
}

export default async function Dashboard() {
  const { db } = await page("owner", "/owner");
  const [d, r, latest, [any]] = await Promise.all([
    dashboard(db), report(db, readRange({})),
    db.select({ o: orders, name: users.name }).from(orders).innerJoin(users, eq(users.id, orders.customerId)).orderBy(desc(orders.id)).limit(6),
    db.select({ id: services.id }).from(services).limit(1),
  ]);
  if (!any) {
    return (
      <>
        <PageHead title="Welcome" />
        <Panel><Empty icon="tub" title="Set up in three steps"><ol className="list-decimal space-y-1 pl-5 text-left"><li>Add your services and prices. You can begin with a ready list.</li><li>Fill in your phone, address and UPI ID in Settings.</li><li>Add your delivery staff.</li></ol>
          <div className="flex flex-wrap justify-center gap-2"><ActionButton action={starterAction} success="Price list added. Change any price you like." go="/owner/services">Use the ready price list</ActionButton><ButtonLink look="soft" href="/owner/settings">Open settings</ButtonLink></div></Empty></Panel>
      </>
    );
  }
  const todo = [
    { n: d.at("placed"), text: "need a pickup person", one: "needs a pickup person", href: "/owner/orders?group=new", icon: "tag" },
    { n: d.at("picked_up"), text: "can go into the laundry", one: "can go into the laundry", href: "/owner/orders?group=laundry", icon: "tub" },
    { n: d.at("ready"), text: "are ready and need a delivery person", one: "is ready and needs a delivery person", href: "/owner/orders?group=ready", icon: "hanger" },
    { n: d.trips.late, text: "are past their delivery date", one: "is past its delivery date", href: "/owner/orders?sort=delivery", icon: "cross", late: true },
    { n: d.checks.n, text: `UPI payments to check, ${rupees(d.checks.sum)}`, one: `UPI payment to check, ${rupees(d.checks.sum)}`, href: "/owner/payments", icon: "done", plain: true },
    { n: d.waitingPlans, text: "plan requests waiting for payment", one: "plan request waiting for payment", href: "/owner/payments", icon: "shirt", plain: true },
  ].filter((t) => t.n > 0);

  return (
    <>
      <PageHead title={fmtDay(today(), true)}><ButtonLink look="soft" href="/owner/orders">All orders</ButtonLink></PageHead>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel title="Needs you now">
          {todo.length ? (
            <ul className="divide-y divide-line">
              {todo.map((t) => (
                <li key={t.text}><Link href={t.href} className="group flex items-center gap-4 rounded-xl px-2 py-3 hover:bg-steam">
                  <span className={`num wide grid size-12 shrink-0 place-items-center rounded-t-2xl rounded-b-md text-xl font-semibold ${t.late ? "bg-red-soft text-red" : "bg-stitch-soft text-stitch-text"}`}>{t.n}</span>
                  <span className="grow group-hover:text-neel-text">{t.plain ? "" : t.n === 1 ? "order " : "orders "}{t.n === 1 ? t.one : t.text}</span><Care name={t.icon} className="size-5.5 text-ink-2" /></Link></li>
              ))}
            </ul>
          ) : <Empty icon="done" title="All caught up"><p>New orders and payments to check appear here.</p></Empty>}
        </Panel>
        <div className="neel-water grid content-between gap-6 rounded-2xl p-5 shadow-lift">
          <div><p className="text-white/85">Collected today</p><p className="num wide text-5xl font-semibold">{rupees(d.today)}</p></div>
          <dl className="border-t-2 border-dashed border-stitch pt-2">
            {[["Pickups due today", d.trips.pickups], ["Deliveries due today", d.trips.deliveries], ["Still to collect", rupees(d.due)]].map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-white/85">{k}</dt><dd className="num text-2xl font-semibold">{v}</dd></div>)}
          </dl>
        </div>
      </div>

      <section aria-label="Orders in progress" className="sheet my-5 p-5">
        <div className="mb-4 flex items-baseline justify-between"><h2 className="text-xl">{d.open} {d.open === 1 ? "order" : "orders"} in progress</h2></div>
        <ol className="scroll-hide flex gap-2 overflow-x-auto pb-1">
          {([["Order placed", ["placed", "pickup_assigned"], "new"], ["Picked up", ["picked_up"], "laundry"], ["In laundry", ["processing"], "laundry"], ["Ready", ["ready", "delivery_assigned"], "ready"], ["On the way", ["out_for_delivery"], "out"], ["Payment due", ["delivered"], "out"]] as const).map(([label, s, g], i) => (
            <li key={label} className="min-w-28 flex-1"><Link href={`/owner/orders?group=${g}`} className="block rounded-xl border-t-4 border-line px-2 pt-2 pb-1 hover:bg-steam" style={d.at(...s) ? { borderColor: "var(--neel)" } : undefined}><span className="flex items-center gap-2 text-ink-2"><Care name={i === 5 ? "done" : STAGES[i].icon} className="size-5" /><span className="narrow">{label}</span></span><span className="num wide text-2xl font-semibold">{d.at(...s)}</span></Link></li>
          ))}
        </ol>
      </section>

      <h2 className="mb-3 text-xl">Last 30 days</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <div className="mb-3 flex items-end justify-between gap-3"><div><h3 className="font-medium text-ink-2">Money collected</h3><p className="num wide text-3xl font-semibold">{rupees(r.now.revenue)}</p></div><p className="text-[0.95rem]"><Change now={r.now.revenue} before={r.previous.revenue} /></p></div>
          <TrendChart money label="Money collected" data={r.series.map((x) => ({ day: x.day, value: x.revenue }))} />
        </Panel>
        <Panel>
          <div className="mb-3 flex items-end justify-between gap-3"><div><h3 className="font-medium text-ink-2">New orders</h3><p className="num wide text-3xl font-semibold">{r.now.orders}</p></div><p className="text-[0.95rem]"><Change now={r.now.orders} before={r.previous.orders} /></p></div>
          <TrendChart label="New orders" data={r.series.map((x) => ({ day: x.day, value: x.orders }))} />
        </Panel>
        <Panel title="Best selling services" action={<Link className="text-neel-text hover:underline" href="/owner/reports">Full report</Link>}>
          <BarList empty="No orders in this period." rows={r.top.slice(0, 6).map((t) => ({ label: t.name, value: t.amount, text: rupees(t.amount), note: qtyLabel(t.qty, t.unit) }))} />
        </Panel>
        <Panel title="Delivery staff" action={<Link className="text-neel-text hover:underline" href="/owner/staff">See all</Link>}>
          {r.team.length ? <ul className="divide-y divide-line">{r.team.filter((t) => t.active).slice(0, 6).map((t) => <li key={t.id}><Link href={`/owner/staff/${t.id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 hover:bg-steam"><span><span className="block font-medium">{t.name}</span><span className="num text-[0.95rem] text-ink-2">{t.trips} trips done{t.rating !== null && `, rated ${t.rating.toFixed(1)}`}</span></span><Badge tone={!t.available ? "grey" : t.open ? "neel" : "green"}>{!t.available ? "Off duty" : t.open ? `${t.open} open` : "Free"}</Badge></Link></li>)}</ul>
            : <Empty icon="scooter" title="No delivery staff yet"><ButtonLink look="soft" href="/owner/staff">Add a person</ButtonLink></Empty>}
        </Panel>
      </div>

      <Panel title="Latest orders" className="mt-5">
        {latest.length ? <ul className="divide-y divide-line">{latest.map(({ o, name }) => (
          <li key={o.id}><Link href={`/owner/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-2 py-3 hover:bg-steam"><span className="min-w-0"><span className="num block font-semibold">{o.number}</span><span className="text-ink-2">{name}, {o.address.pincode}</span></span><span className="flex w-full items-center gap-3 sm:w-auto"><StatusBadge status={o.status} /><span className="num ml-auto min-w-20 text-right font-semibold">{rupees(o.total)}</span></span></Link></li>
        ))}</ul> : <Empty icon="tag" title="No orders yet"><p>{STATUS.placed.label}s appear here the moment a customer books.</p></Empty>}
      </Panel>
    </>
  );
}
