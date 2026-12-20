import Link from "next/link";
import { FilterBar, FilterInput, FilterSelect, Table, Td } from "@/components/filters";
import { METHOD } from "@/components/order-parts";
import { PaymentCheck, RecordPayment } from "@/components/owner-parts";
import { Badge, Empty, PageHead, Pager, Panel } from "@/components/ui";
import { fmtStamp } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { payState } from "@/lib/status";
import { listPayments, planRequests, refundsDue, toCheck } from "@/server/owner-read";

type Q = { q?: string; method?: string; kind?: string; from?: string; to?: string; page?: string };
export default async function Payments({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const { db } = await page("owner", "/owner/payments");
  const [checks, requests, refunds, r] = await Promise.all([toCheck(db), planRequests(db), refundsDue(db), listPayments(db, q)]);
  const waiting = requests.filter((x) => !checks.some((c) => c.p.membershipId === x.id));
  return (
    <>
      <PageHead title="Payments" />
      <div className="grid gap-5">
        {checks.length > 0 && (
          <Panel title={`Check ${checks.length} UPI ${checks.length === 1 ? "payment" : "payments"}`}>
            <p className="mb-2 text-ink-2">Find the reference number in your bank or UPI app, then confirm.</p>
            <ul className="divide-y divide-line">{checks.map(({ p, customer, number, plan }) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="num text-xl font-semibold">{rupees(p.amount)}</p><p>Reference <span className="num font-medium select-all">{p.reference}</span></p><p className="text-ink-2">{customer}, {p.orderId ? <Link className="text-neel-text hover:underline" href={`/owner/orders/${p.orderId}`}>{number}</Link> : `${plan} plan`}, {fmtStamp(p.createdAt)}</p></div><PaymentCheck id={p.id} amount={p.amount} /></li>
            ))}</ul>
          </Panel>
        )}
        {refunds.length > 0 && <Panel title="Refunds to send"><ul className="divide-y divide-line">{refunds.map(({ o, name }) => <li key={o.id}><Link href={`/owner/orders/${o.id}`} className="flex items-center justify-between gap-3 rounded-xl px-2 py-3 hover:bg-steam"><span><span className="num font-semibold">{o.number}</span><span className="block text-ink-2">{name}</span></span><span className="num font-semibold text-red">{rupees(payState(o).refund)}</span></Link></li>)}</ul></Panel>}
        {waiting.length > 0 && <Panel title="Plan requests"><ul className="divide-y divide-line">{waiting.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="block font-medium">{m.plan}, {rupees(m.price)}</span><span className="num text-ink-2"><Link className="text-neel-text hover:underline" href={`/owner/customers/${m.userId}`}>{m.name}</Link>, {m.phone}, {fmtStamp(m.at)}</span></span><RecordPayment look="soft" membershipId={m.id} due={m.price} label="Record payment" /></li>)}</ul></Panel>}

        <div>
          <FilterBar action="/owner/payments" clear={Object.values(q).some(Boolean)}>
            <FilterInput label="Search" name="q" type="search" defaultValue={q.q} placeholder="Order, customer or reference" className="w-full sm:w-64" />
            <FilterSelect label="Method" name="method" defaultValue={q.method ?? ""} options={[["", "Any"], ...Object.entries(METHOD)]} />
            <FilterSelect label="Type" name="kind" defaultValue={q.kind ?? ""} options={[["", "All"], ["payment", "Payments"], ["refund", "Refunds"], ["rejected", "Not found"]]} />
            <FilterInput label="From" name="from" type="date" defaultValue={q.from} /><FilterInput label="To" name="to" type="date" defaultValue={q.to} />
          </FilterBar>
          <Panel title="All transactions" action={<p className="num text-ink-2">{r.total} records, {rupees(r.net)} received</p>}>
            {r.rows.length ? (
              <Table label="Transactions" head={["When", "Customer", "For", "Method", { label: "Amount", right: true }]}>
                {r.rows.map(({ p, customer, number, plan }) => (
                  <tr key={p.id}><Td className="num">{fmtStamp(p.createdAt)}</Td><Td>{customer}</Td><Td>{p.orderId ? <Link className="num text-neel-text hover:underline" href={`/owner/orders/${p.orderId}`}>{number}</Link> : `${plan ?? "Membership"} plan`}</Td>
                    <Td>{METHOD[p.method]}{p.reference && <span className="num block text-[0.95rem] text-ink-2">{p.reference.split("-REJECTED-")[0].split("-rejected-")[0]}</span>}</Td>
                    <Td right><span className="font-semibold">{p.kind === "refund" ? "−" : ""}{rupees(p.amount)}</span>{p.status !== "verified" && <Badge className="ml-2" tone={p.status === "submitted" ? "marigold" : "red"}>{p.status === "submitted" ? "To check" : "Not found"}</Badge>}{p.kind === "refund" && <Badge className="ml-2" tone="grey">Refund</Badge>}</Td></tr>
                ))}
              </Table>
            ) : <Empty icon="tag" title="No transactions"><p>Payments appear here as you receive them.</p></Empty>}
            <Pager page={r.page} pages={r.pages} href={(p) => `/owner/payments?${new URLSearchParams({ ...Object.fromEntries(Object.entries(q).filter((e): e is [string, string] => !!e[1])), page: String(p) })}`} />
          </Panel>
        </div>
      </div>
    </>
  );
}
