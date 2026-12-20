import Link from "next/link";
import { Badge, Empty, PageHead, Pager, Panel } from "@/components/ui";
import { fmtStamp } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { TASK_LABEL } from "@/lib/status";
import { pageNo, riderTrips } from "@/server/owner-read";

const SIZE = 20;
export default async function History({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const n = pageNo((await searchParams).page);
  const { user, db } = await page("delivery", "/rider/history");
  const list = await riderTrips(db, user.id, SIZE + 1, (n - 1) * SIZE, false);
  return (
    <>
      <PageHead title="History" />
      <Panel>
        {list.length ? <ul className="divide-y divide-line">{list.slice(0, SIZE).map(({ t, number, address }) => (
          <li key={t.id}><Link href={`/rider/tasks/${t.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-2 py-3 hover:bg-steam"><span><span className="block"><span className="font-medium">{t.kind === "pickup" ? "Pickup" : "Delivery"}</span> <span className="num">{number}</span></span><span className="num text-[0.95rem] text-ink-2">{address.pincode}, {fmtStamp(t.doneAt ?? t.createdAt)}</span></span><span className="flex items-center gap-3">{t.cash > 0 && <span className="num text-ink-2">{rupees(t.cash)} cash</span>}<Badge tone={t.status === "done" ? "green" : "red"}>{TASK_LABEL[t.status]}</Badge></span></Link></li>
        ))}</ul> : <Empty icon="scooter" title="No finished trips yet"><p>Every trip you finish is kept here.</p></Empty>}
        <Pager page={n} pages={n + (list.length > SIZE ? 1 : 0)} href={(p) => `/rider/history?page=${p}`} />
      </Panel>
    </>
  );
}
