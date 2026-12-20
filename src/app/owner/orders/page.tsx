import Link from "next/link";
import { FilterBar, FilterInput, FilterSelect, Table, Tabs, Td } from "@/components/filters";
import { NextStep } from "@/components/owner-parts";
import { Badge, Empty, PageHead, Pager, Panel, PayBadge, StatusBadge } from "@/components/ui";
import { fmtDay, slotLabel, today } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { reached } from "@/lib/status";
import { GROUPS, listRiders, searchOrders, type OrderQuery } from "@/server/owner-read";

/** The next date that matters for an order, and whether it has passed. */
function when(o: Awaited<ReturnType<typeof searchOrders>>["rows"][number]["o"], day: string) {
  const out = reached(o.status, "picked_up");
  const date = out ? o.deliveryDate : o.pickupDate;
  const late = date < day && !reached(o.status, "delivered") && o.status !== "cancelled";
  return { late, text: `${out ? "Deliver" : "Pick up"} ${fmtDay(date)}${late ? ", late" : ""}`, slot: slotLabel(out ? o.deliverySlot : o.pickupSlot) };
}

export default async function Orders({ searchParams }: { searchParams: Promise<OrderQuery> }) {
  const q = await searchParams;
  const { db } = await page("owner", "/owner/orders");
  const [r, riders] = await Promise.all([searchOrders(db, { ...q, customer: undefined }), listRiders(db)]);
  const link = (v: Partial<OrderQuery>) => `/owner/orders?${new URLSearchParams(Object.entries({ ...q, page: "", ...v }).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")).toString()}`;
  const day = today();
  return (
    <>
      <PageHead title="Orders" />
      <Tabs label="Order groups" now={r.group} tabs={[...Object.entries(GROUPS).map(([key, g]) => ({ key, label: g.label, href: link({ group: key }), n: r.count(key) })), { key: "all", label: "All", href: link({ group: "all" }) }]} />
      <FilterBar action="/owner/orders" clear={!!(q.q || q.pay || q.from || q.to || q.sort)}>
        <input type="hidden" name="group" value={r.group} />
        <FilterInput label="Search" name="q" type="search" defaultValue={q.q} placeholder="Order, name, mobile or pincode" className="w-full sm:w-64" />
        <FilterSelect label="Payment" name="pay" defaultValue={q.pay ?? ""} options={[["", "Any"], ["unpaid", "Unpaid"], ["paid", "Paid"], ["refund", "Refund due"]]} />
        <FilterSelect label="Sort by" name="sort" defaultValue={q.sort ?? "new"} options={[["new", "Newest"], ["old", "Oldest"], ["pickup", "Pickup date"], ["delivery", "Delivery date"], ["amount", "Amount"]]} />
        <FilterInput label="Booked from" name="from" type="date" defaultValue={q.from} />
        <FilterInput label="To" name="to" type="date" defaultValue={q.to} />
      </FilterBar>
      <Panel>
        {r.rows.length ? (
          <>
          <ul className="divide-y divide-line md:hidden">
            {r.rows.map(({ o, name, phone }) => {
              const w = when(o, day);
              return (
                <li key={o.id} className="py-4 first:pt-0">
                  <div className="flex items-start justify-between gap-3"><div><Link href={`/owner/orders/${o.id}`} className="num inline-flex min-h-8 items-center font-semibold text-neel-text hover:underline">{o.number}</Link><p>{name}</p><a href={`tel:${phone}`} className="num text-[0.95rem] text-ink-2">{phone}</a></div><div className="text-right"><p className="num font-semibold">{rupees(o.total)}</p><PayBadge order={o} /></div></div>
                  <p className={`mt-1 text-[0.95rem] ${w.late ? "font-medium text-red" : "text-ink-2"}`}>{w.text}, {w.slot}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2"><StatusBadge status={o.status} />{o.express && <Badge tone="marigold">Express</Badge>}</div><NextStep look="soft" order={{ id: o.id, status: o.status, pincode: o.address.pincode }} riders={riders} /></div>
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block"><Table label="Orders" head={["Order", "Customer", "Next date", "Status", { label: "Amount", right: true }, "Next step"]}>
            {r.rows.map(({ o, name, phone }) => {
              const w = when(o, day);
              return (
                <tr key={o.id} className="hover:bg-sheet-2/60">
                  <Td><Link href={`/owner/orders/${o.id}`} className="num font-semibold text-neel-text hover:underline">{o.number}</Link>{o.express && <Badge tone="marigold" className="ml-2">Express</Badge>}</Td>
                  <Td><span className="block">{name}</span><span className="num text-[0.95rem] text-ink-2">{phone}, {o.address.pincode}</span></Td>
                  <Td><span className={`block ${w.late ? "font-medium text-red" : ""}`}>{w.text}</span><span className="text-[0.95rem] text-ink-2">{w.slot}</span></Td>
                  <Td><StatusBadge status={o.status} /></Td>
                  <Td right><span className="block font-semibold">{rupees(o.total)}</span><PayBadge order={o} /></Td>
                  <Td><NextStep look="soft" order={{ id: o.id, status: o.status, pincode: o.address.pincode }} riders={riders} /></Td>
                </tr>
              );
            })}
          </Table></div>
          </>
        ) : <Empty icon="tag" title={q.q || q.pay || q.from || q.to ? "No orders match" : "No orders here"}><p>{q.q || q.pay || q.from || q.to ? "Change the filters, or clear them." : "Orders move here as work goes on."}</p></Empty>}
        <Pager page={r.page} pages={r.pages} href={(p) => link({ page: String(p) })} />
      </Panel>
    </>
  );
}
