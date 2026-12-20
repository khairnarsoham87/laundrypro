import Link from "next/link";
import { FilterBar, FilterInput, FilterSelect, Table, Td } from "@/components/filters";
import { Badge, Empty, PageHead, Pager, Panel } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { listCustomers } from "@/server/owner-read";

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; page?: string }> }) {
  const q = await searchParams;
  const { db } = await page("owner", "/owner/customers");
  const r = await listCustomers(db, q);
  return (
    <>
      <PageHead title="Customers"><p className="num text-ink-2">{r.total} {r.total === 1 ? "person" : "people"}</p></PageHead>
      <FilterBar action="/owner/customers" clear={!!q.q}>
        <FilterInput label="Search" name="q" type="search" defaultValue={q.q} placeholder="Name, mobile or email" className="w-full sm:w-72" />
        <FilterSelect label="Sort by" name="sort" defaultValue={q.sort ?? ""} options={[["", "Latest order"], ["spent", "Most spent"], ["orders", "Most orders"], ["name", "Name"]]} />
      </FilterBar>
      <Panel>
        {r.rows.length ? (
          <Table label="Customers" head={["Name", "Last order", { label: "Orders", right: true }, { label: "Spent", right: true }, { label: "Points", right: true }]}>
            {r.rows.map((c) => (
              <tr key={c.id} className="hover:bg-sheet-2/60">
                <Td><Link href={`/owner/customers/${c.id}`} className="font-semibold text-neel-text hover:underline">{c.name}</Link>{!c.active && <Badge tone="red" className="ml-2">Blocked</Badge>}<span className="num block text-[0.95rem] text-ink-2">{c.phone}</span></Td>
                <Td className="num">{c.last ? fmtDate(c.last) : <span className="text-ink-2">None yet</span>}</Td><Td right>{c.orders}</Td><Td right className="font-semibold">{rupees(c.spent)}</Td><Td right>{c.points}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty icon="shirt" title={q.q ? "Nobody matches" : "No customers yet"}><p>{q.q ? "Try another name or number." : "People appear here when they create an account."}</p></Empty>}
        <Pager page={r.page} pages={r.pages} href={(p) => `/owner/customers?${new URLSearchParams({ ...(q.q ? { q: q.q } : {}), ...(q.sort ? { sort: q.sort } : {}), page: String(p) })}`} />
      </Panel>
    </>
  );
}
