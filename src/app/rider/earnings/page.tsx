import { TrendChart } from "@/components/charts";
import { PageHead, Pairs, Panel } from "@/components/ui";
import { fmtStamp } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { oneRider, riderLedger } from "@/server/owner-read";
import { staffBalance } from "@/server/payments";
import { staffStats } from "@/server/reports";

export default async function Earnings() {
  const { user, db } = await page("delivery", "/rider/earnings");
  const [st, b, ledger, me] = await Promise.all([staffStats(db, user.id), staffBalance(db, user.id), riderLedger(db, user.id), oneRider(db, user.id)]);
  return (
    <>
      <PageHead title="Earnings" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Panel title="To be paid to you"><p className="num wide text-3xl font-semibold">{rupees(b.earningsDue)}</p><p className="mt-1 text-ink-2">{rupees(me?.staff.perTrip ?? 0)} for each finished trip</p></Panel>
            <Panel title="Cash to hand over"><p className="num wide text-3xl font-semibold">{rupees(b.cashInHand)}</p><p className="mt-1 text-ink-2">{b.cashInHand ? "Give it to the owner, who records it." : "You have no cash to give."}</p></Panel>
          </div>
          <Panel title="Earned in the last 14 days"><TrendChart money label="Earned" data={st.series.map((d) => ({ day: d.day, value: d.earned }))} /></Panel>
        </div>
        <div className="grid grid-cols-1 gap-5">
          <Panel title="Performance"><Pairs rows={[["Today", `${rupees(st.today.earned)}, ${st.today.pickups + st.today.deliveries} trips`], ["This month", `${rupees(st.month.earned)}, ${st.month.trips} trips`], ["All time", `${rupees(b.earned)}, ${st.done} trips`], ["Customer rating", st.rating === null ? "None yet" : `${st.rating.toFixed(1)} from ${st.ratings}`], st.acceptRate !== null && ["Trips accepted", `${st.acceptRate}%`]]} /></Panel>
          <Panel title="Money records">{ledger.length ? <ul className="divide-y divide-line">{ledger.map((l) => <li key={l.id} className="flex items-baseline justify-between gap-3 py-2"><span>{l.kind === "handover" ? "You gave cash" : "Paid to you"}<span className="num block text-[0.95rem] text-ink-2">{fmtStamp(l.createdAt)}{l.note && `, ${l.note}`}</span></span><span className="num font-semibold">{rupees(l.amount)}</span></li>)}</ul> : <p className="text-ink-2">Payments and cash handed over are listed here.</p>}</Panel>
        </div>
      </div>
    </>
  );
}
