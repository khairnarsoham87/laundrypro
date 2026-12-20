import { and, desc, gte, lte } from "drizzle-orm";
import { removeExpenseAction, saveExpenseAction } from "@/actions/owner";
import { BarList } from "@/components/charts";
import { ActionButton, FormDialog, type FieldSpec } from "@/components/forms";
import { RangeBar } from "@/components/range";
import { Empty, PageHead, Panel } from "@/components/ui";
import { expenses } from "@/db/schema";
import { fmtDay, today } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { readRange } from "@/server/reports";

const FIELDS: FieldSpec[] = [{ name: "category", label: "Type", half: true, placeholder: "Detergent, electricity, fuel" }, { name: "amount", label: "Amount", type: "money", half: true }, { name: "spentOn", label: "Date", type: "date", half: true }, { name: "note", label: "Note", optional: true, half: true }];
export default async function Expenses({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const r = readRange(await searchParams);
  const { db } = await page("owner", "/owner/expenses");
  const list = await db.select().from(expenses).where(and(gte(expenses.spentOn, r.from), lte(expenses.spentOn, r.to))).orderBy(desc(expenses.spentOn), desc(expenses.id)).limit(500);
  const groups = Object.entries(list.reduce<Record<string, number>>((a, e) => ({ ...a, [e.category]: (a[e.category] ?? 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <PageHead title="Expenses"><FormDialog button="Add an expense" title="Add an expense" action={saveExpenseAction} submit="Add expense" success="Expense added" fields={FIELDS} values={{ spentOn: today(), note: "" }} /></PageHead>
      <RangeBar base="/owner/expenses" range={r} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <Panel title="All expenses">
          {list.length ? <ul className="divide-y divide-line">{list.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 py-2.5"><div className="min-w-0 grow"><p className="font-medium">{e.category}</p><p className="num text-[0.95rem] text-ink-2">{fmtDay(e.spentOn)}{e.note && `, ${e.note}`}</p></div><span className="num font-semibold">{rupees(e.amount)}</span>
              <div className="flex"><FormDialog look="ghost" button="Change" title="Change expense" action={saveExpenseAction} hidden={{ id: e.id }} submit="Save" success="Expense saved" fields={FIELDS} values={{ category: e.category, amount: e.amount, spentOn: e.spentOn, note: e.note }} />
                <ActionButton look="ghost" action={removeExpenseAction.bind(null, e.id)} success="Expense deleted" confirm={{ title: "Delete this expense?", body: `${e.category}, ${rupees(e.amount)}. It is removed from your reports.`, yes: "Delete", danger: true }}>Delete</ActionButton></div></li>
          ))}</ul> : <Empty icon="tag" title="No expenses in this period"><p>Add what you spend, and the report shows your real profit.</p></Empty>}
        </Panel>
        <Panel title="Where it went"><p className="num wide mb-4 text-3xl font-semibold">{rupees(list.reduce((a, e) => a + e.amount, 0))}</p><BarList empty="Nothing spent in this period." rows={groups.map(([label, value]) => ({ label, value, text: rupees(value) }))} /></Panel>
      </div>
    </>
  );
}
