import Link from "next/link";
import { notFound } from "next/navigation";
import { userActiveAction } from "@/actions/owner";
import { ActionButton } from "@/components/forms";
import { ResetPassword } from "@/components/owner-parts";
import { Badge, buttonClass, Empty, PageHead, Pager, Pairs, Panel, StatusBadge } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { oneCustomer, searchOrders } from "@/server/owner-read";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const id = Number((await params).id);
  const { db } = await page("owner", `/owner/customers/${id}`);
  const c = await oneCustomer(db, id);
  if (!c) notFound();
  const list = await searchOrders(db, { customer: id, page: (await searchParams).page }, 10);
  const u = c.user;
  return (
    <>
      <PageHead back={{ href: "/owner/customers", label: "customers" }} title={u.name}>{!u.active && <Badge tone="red">Blocked</Badge>}<a className={buttonClass("soft")} href={`tel:${u.phone}`}>Call</a></PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <Panel title="Orders">
          {list.rows.length ? <ul className="divide-y divide-line">{list.rows.map(({ o }) => <li key={o.id}><Link href={`/owner/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-3 hover:bg-steam"><span><span className="num block font-semibold">{o.number}</span><span className="num text-[0.95rem] text-ink-2">{fmtDate(o.createdAt)}</span></span><span className="flex items-center gap-3"><StatusBadge status={o.status} /><span className="num min-w-18 text-right font-semibold">{rupees(o.total)}</span></span></Link></li>)}</ul> : <Empty icon="tag" title="No orders yet" />}
          <Pager page={list.page} pages={list.pages} href={(p) => `/owner/customers/${id}?page=${p}`} />
        </Panel>
        <div className="grid grid-cols-1 gap-5">
          <Panel title="Summary"><Pairs rows={[["Mobile", u.phone], !!u.email && ["Email", u.email], ["Orders", c.orders], ["Paid in total", rupees(c.spent)], c.due > 0 && ["Still to pay", rupees(c.due)], ["Points", u.points], c.rating.avg !== null && ["Average rating", `${c.rating.avg.toFixed(1)} from ${c.rating.n}`], !!c.member && ["Plan", `${c.member.name}, until ${fmtDate(c.member.endsAt!)}`], ["Joined", fmtDate(u.createdAt)]]} /></Panel>
          <Panel title="Addresses">{c.places.length ? <ul className="space-y-3">{c.places.map((a) => <li key={a.id}><p className="font-medium">{a.label}</p><p className="text-ink-2">{a.line1}, {a.landmark && `${a.landmark}, `}{a.city} {a.pincode}</p></li>)}</ul> : <p className="text-ink-2">No saved address.</p>}</Panel>
          <Panel title="Account">
            <div className="flex flex-wrap gap-2">
              <ResetPassword userId={u.id} name={u.name} />
              <ActionButton look={u.active ? "danger" : "soft"} action={userActiveAction.bind(null, u.id, !u.active)} success={u.active ? "Customer blocked" : "Customer can log in again"} confirm={u.active ? { title: `Block ${u.name}?`, body: "They cannot log in or book. Their orders stay.", yes: "Block", danger: true } : { title: `Allow ${u.name} again?`, body: "They can log in and book.", yes: "Allow" }}>{u.active ? "Block customer" : "Allow again"}</ActionButton>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
