import { BarList, TrendChart } from "@/components/charts";
import { Table, Td } from "@/components/filters";
import { METHOD } from "@/components/order-parts";
import { PrintButton } from "@/components/owner-parts";
import { RangeBar } from "@/components/range";
import { buttonClass, PageHead, Panel } from "@/components/ui";
import { fmtDay } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { readRange, report } from "@/server/reports";

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const range = readRange(await searchParams);
  const { db } = await page("owner", "/owner/reports");
  const r = await report(db, range);
  const profit = (x: typeof r.now) => x.revenue - x.expenses;
  const rows: [string, string, string][] = [
    ["Money collected", rupees(r.now.revenue), rupees(r.previous.revenue)], ["Expenses", rupees(r.now.expenses), rupees(r.previous.expenses)], ["Profit", rupees(profit(r.now)), rupees(profit(r.previous))],
    ["New orders", String(r.now.orders), String(r.previous.orders)], ["Completed", String(r.now.completed), String(r.previous.completed)], ["Cancelled", String(r.now.cancelled), String(r.previous.cancelled)],
  ];
  return (
    <>
      <PageHead title="Reports"><PrintButton>Print or save PDF</PrintButton><a className={buttonClass("primary", "no-print")} href={`/api/report?from=${range.from}&to=${range.to}`}>Download Excel</a></PageHead>
      <RangeBar base="/owner/reports" range={range} />
      <p className="mb-4 text-ink-2">{fmtDay(range.from, true)} to {fmtDay(range.to, true)}</p>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Summary" className="lg:col-span-2">
          <Table label="Summary" head={["", { label: "This period", right: true }, { label: `The ${r.series.length} days before`, right: true }]}>
            {rows.map(([k, a, b]) => <tr key={k}><Td className={k === "Profit" ? "font-semibold" : ""}>{k}</Td><Td right className="font-semibold">{a}</Td><Td right className="text-ink-2">{b}</Td></tr>)}
          </Table>
          <p className="mt-3 text-ink-2">GST on completed orders: <span className="num">{rupees(r.tax)}</span>. {r.rating.n > 0 ? `Rating: ${r.rating.avg.toFixed(1)} from ${r.rating.n} ${r.rating.n === 1 ? "review" : "reviews"}.` : "No reviews in this period."}</p>
        </Panel>
        {r.series.length > 1 && <><Panel title="Money collected each day"><TrendChart money label="Money collected" data={r.series.map((x) => ({ day: x.day, value: x.revenue }))} /></Panel><Panel title="New orders each day"><TrendChart label="New orders" data={r.series.map((x) => ({ day: x.day, value: x.orders }))} /></Panel></>}
        <Panel title="Services by value"><BarList empty="No orders in this period." rows={r.top.map((t) => ({ label: t.name, value: t.amount, text: rupees(t.amount), note: qtyLabel(t.qty, t.unit) }))} /></Panel>
        <div className="grid grid-cols-1 gap-5">
          <Panel title="How people paid"><BarList empty="No payments in this period." rows={r.methods.sort((a, b) => b.net - a.net).map((m) => ({ label: METHOD[m.method], value: m.net, text: rupees(m.net) }))} /></Panel>
          <Panel title="Expenses by type"><BarList empty="No expenses in this period." rows={r.byExpense.map((e) => ({ label: e.name, value: e.amount, text: rupees(e.amount) }))} /></Panel>
        </div>
        <Panel title="Delivery staff" className="lg:col-span-2">
          {r.team.length ? <Table label="Delivery staff" head={["Name", { label: "Trips", right: true }, { label: "Average time", right: true }, { label: "Rating", right: true }, { label: "Earned", right: true }]}>{r.team.map((t) => <tr key={t.id}><Td>{t.name}</Td><Td right>{t.trips}</Td><Td right>{t.minutes === null ? "" : `${Math.round(t.minutes)} min`}</Td><Td right>{t.rating === null ? "None" : t.rating.toFixed(1)}</Td><Td right>{rupees(t.earned)}</Td></tr>)}</Table> : <p className="text-ink-2">No delivery staff yet.</p>}
        </Panel>
      </div>
    </>
  );
}
