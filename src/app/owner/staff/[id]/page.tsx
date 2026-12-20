import Link from "next/link";
import { notFound } from "next/navigation";
import { staffMoneyAction, updateStaffAction, userActiveAction } from "@/actions/owner";
import { BarList } from "@/components/charts";
import { ActionButton, FormDialog } from "@/components/forms";
import { ResetPassword } from "@/components/owner-parts";
import { Badge, buttonClass, Empty, PageHead, Pager, Pairs, Panel } from "@/components/ui";
import { fmtDay, fmtStamp } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { TASK_LABEL } from "@/lib/status";
import { oneRider, pageNo, riderLedger, riderTrips } from "@/server/owner-read";
import { staffBalance } from "@/server/payments";
import { staffStats } from "@/server/reports";

const SIZE = 12;
export default async function StaffPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const id = Number((await params).id);
  const { db } = await page("owner", `/owner/staff/${id}`);
  const row = await oneRider(db, id);
  if (!row) notFound();
  const { user: u, staff: s } = row;
  const n = pageNo((await searchParams).page);
  const [st, b, trips, ledger] = await Promise.all([staffStats(db, id), staffBalance(db, id), riderTrips(db, id, SIZE + 1, (n - 1) * SIZE), riderLedger(db, id)]);
  const money = (kind: "handover" | "payout", max: number) => (
    <FormDialog look="soft" button={kind === "handover" ? "Record cash received" : "Record payment made"} title={kind === "handover" ? `Cash from ${u.name}` : `Pay ${u.name}`} action={staffMoneyAction} hidden={{ staffId: id, kind }} submit="Record" success="Recorded" values={{ amount: max, note: "" }} fields={[{ name: "amount", label: "Amount", type: "money", hint: `Up to ${rupees(max)}` }, { name: "note", label: "Note", optional: true }]} />
  );
  return (
    <>
      <PageHead back={{ href: "/owner/staff", label: "delivery staff" }} title={u.name}>
        <Badge tone={!u.active ? "red" : s.available ? "green" : "grey"}>{!u.active ? "Switched off" : s.available ? "On duty" : "Off duty"}</Badge><a className={buttonClass("soft")} href={`tel:${u.phone}`}>Call</a>
        <FormDialog button="Change details" look="line" title="Change details" action={updateStaffAction} hidden={{ id }} submit="Save" success="Details saved" values={{ name: u.name, vehicle: s.vehicle, area: s.area, perTrip: s.perTrip }}
          fields={[{ name: "name", label: "Full name", half: true }, { name: "perTrip", label: "Pay for each trip", type: "money", half: true }, { name: "vehicle", label: "Vehicle", optional: true }, { name: "area", label: "Pincodes or areas", optional: true, hint: "Separate with commas." }]} />
      </PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Panel title="Cash with them"><p className="num wide mb-4 text-3xl font-semibold">{rupees(b.cashInHand)}</p>{b.cashInHand > 0 ? money("handover", b.cashInHand) : <p className="text-ink-2">Nothing to hand over.</p>}</Panel>
            <Panel title="Pay due to them"><p className="num wide mb-4 text-3xl font-semibold">{rupees(b.earningsDue)}</p>{b.earningsDue > 0 ? money("payout", b.earningsDue) : <p className="text-ink-2">Everything is paid.</p>}</Panel>
          </div>
          <Panel title="Trips">
            {trips.length ? <ul className="divide-y divide-line">{trips.slice(0, SIZE).map(({ t, number, orderId, customer, address }) => (
              <li key={t.id}><Link href={`/owner/orders/${orderId}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-3 hover:bg-steam"><span><span className="block"><span className="font-medium">{t.kind === "pickup" ? "Pickup" : "Delivery"}</span> <span className="num">{number}</span></span><span className="num text-[0.95rem] text-ink-2">{customer}, {address.pincode}, {fmtStamp(t.doneAt ?? t.createdAt)}{t.reason && `. ${t.reason}`}</span></span><span className="flex items-center gap-2">{t.cash > 0 && <span className="num text-ink-2">{rupees(t.cash)} cash</span>}<Badge tone={t.status === "done" ? "green" : t.status === "rejected" ? "red" : t.status === "cancelled" ? "grey" : "neel"}>{t.status === "assigned" ? "Not answered" : TASK_LABEL[t.status]}</Badge></span></Link></li>
            ))}</ul> : <Empty icon="scooter" title="No trips yet" />}
            <Pager page={n} pages={n + (trips.length > SIZE ? 1 : 0)} href={(p) => `/owner/staff/${id}?page=${p}`} />
          </Panel>
        </div>
        <div className="grid grid-cols-1 gap-5">
          <Panel title="Performance"><Pairs rows={[["Today", `${st.today.pickups} pickups, ${st.today.deliveries} deliveries`], ["This month", `${st.month.trips} trips`], ["All time", `${st.done} trips`], st.acceptRate !== null && ["Accepts", `${st.acceptRate}%`], ["Rating", st.rating === null ? "None yet" : `${st.rating.toFixed(1)} from ${st.ratings}`], ["Mobile", u.phone], !!s.vehicle && ["Vehicle", s.vehicle], !!s.area && ["Covers", s.area], ["Pay for each trip", rupees(s.perTrip)]]} /></Panel>
          <Panel title="Trips in the last 7 days"><BarList empty="No trips." rows={st.series.slice(-7).reverse().map((d) => ({ label: fmtDay(d.day), value: d.trips, text: String(d.trips) }))} /></Panel>
          {ledger.length > 0 && <Panel title="Money records"><ul className="divide-y divide-line">{ledger.map((l) => <li key={l.id} className="flex items-baseline justify-between gap-3 py-2"><span>{l.kind === "handover" ? "Cash received" : "Paid to them"}<span className="num block text-[0.95rem] text-ink-2">{fmtStamp(l.createdAt)}{l.note && `, ${l.note}`}</span></span><span className="num font-semibold">{rupees(l.amount)}</span></li>)}</ul></Panel>}
          <Panel title="Account"><div className="flex flex-wrap gap-2"><ResetPassword userId={id} name={u.name} />
            <ActionButton look={u.active ? "danger" : "soft"} action={userActiveAction.bind(null, id, !u.active)} success="Saved" confirm={u.active ? { title: `Switch off ${u.name}?`, body: "They cannot log in and get no new trips. Their records stay.", yes: "Switch off", danger: true } : { title: `Switch on ${u.name}?`, body: "They can log in and get trips again.", yes: "Switch on" }}>{u.active ? "Switch off" : "Switch on"}</ActionButton></div></Panel>
        </div>
      </div>
    </>
  );
}
