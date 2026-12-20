import { addDays, monthStart, today } from "@/lib/dates";
import { FilterBar, FilterInput, Tabs } from "./filters";

/** Quick periods and exact dates, shared by reports and expenses. */
export function RangeBar({ base, range }: { base: string; range: { from: string; to: string } }) {
  const day = today();
  const last = addDays(monthStart(), -1);
  const quick = [["Today", day, day], ["7 days", addDays(day, -6), day], ["30 days", addDays(day, -29), day], ["This month", monthStart(), day], ["Last month", monthStart(last), last], ["90 days", addDays(day, -89), day]];
  const now = quick.find(([, f, t]) => f === range.from && t === range.to)?.[0] ?? "";
  return (
    <div className="no-print">
      <Tabs label="Period" now={now} tabs={quick.map(([label, from, to]) => ({ key: label, label, href: `${base}?from=${from}&to=${to}` }))} />
      <FilterBar action={base}><FilterInput key={`f${range.from}`} label="From" name="from" type="date" defaultValue={range.from} /><FilterInput key={`t${range.to}`} label="To" name="to" type="date" defaultValue={range.to} /></FilterBar>
    </div>
  );
}
