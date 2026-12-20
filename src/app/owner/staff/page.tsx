import Link from "next/link";
import { Table, Td } from "@/components/filters";
import { AddStaff } from "@/components/owner-parts";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { monthStart, today } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { staffTable } from "@/server/reports";

export default async function Staff() {
  const { db } = await page("owner", "/owner/staff");
  const list = await staffTable(db, { from: monthStart(), to: today() });
  return (
    <>
      <PageHead title="Delivery staff"><AddStaff /></PageHead>
      <Panel>
        {list.length ? (
          <Table label="Delivery staff" head={["Name", "Now", { label: "Trips this month", right: true }, { label: "Average time", right: true }, { label: "Rating", right: true }, { label: "Earned this month", right: true }, { label: "Cash with them", right: true }]}>
            {list.map((s) => (
              <tr key={s.id} className="hover:bg-sheet-2/60">
                <Td><Link href={`/owner/staff/${s.id}`} className="font-semibold text-neel-text hover:underline">{s.name}</Link><span className="num block text-[0.95rem] text-ink-2">{s.phone}{s.area && `, ${s.area}`}</span></Td>
                <Td><Badge tone={!s.active ? "red" : !s.available ? "grey" : s.open ? "neel" : "green"}>{!s.active ? "Switched off" : !s.available ? "Off duty" : s.open ? `${s.open} open ${s.open === 1 ? "trip" : "trips"}` : "Free"}</Badge></Td>
                <Td right>{s.trips}</Td><Td right>{s.minutes === null ? "" : `${Math.round(s.minutes)} min`}</Td><Td right>{s.rating === null ? <span className="text-ink-2">None</span> : s.rating.toFixed(1)}</Td><Td right>{rupees(s.earned)}</Td><Td right className={s.cashInHand ? "font-semibold" : "text-ink-2"}>{rupees(s.cashInHand)}</Td>
              </tr>
            ))}
          </Table>
        ) : <Empty icon="scooter" title="No delivery staff yet"><p>Add a person. You get a one-time password to give them.</p></Empty>}
      </Panel>
    </>
  );
}
