import Link from "next/link";
import { Tabs } from "@/components/filters";
import { Empty, PageHead, Panel } from "@/components/ui";
import { fmtStamp } from "@/lib/dates";
import { page } from "@/lib/session";
import { listTickets } from "@/server/owner-read";

export default async function Support({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "open" } = await searchParams;
  const { db } = await page("owner", "/owner/support");
  const list = await listTickets(db, show);
  return (
    <>
      <PageHead title="Support" />
      <Tabs label="Messages" now={show} tabs={[{ key: "open", label: "Needs a reply", href: "/owner/support" }, { key: "answered", label: "Answered", href: "/owner/support?show=answered" }, { key: "closed", label: "Closed", href: "/owner/support?show=closed" }]} />
      <Panel>{list.length ? <ul className="divide-y divide-line">{list.map(({ t, name, role }) => <li key={t.id}><Link href={`/owner/support/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-3 hover:bg-steam"><span><span className="block font-medium">{t.subject}</span><span className="text-ink-2">{name}{role === "delivery" && ", delivery staff"}</span></span><span className="num text-[0.95rem] text-ink-2">{fmtStamp(t.updatedAt)}</span></Link></li>)}</ul>
        : <Empty icon="done" title={show === "open" ? "Nobody is waiting" : "Nothing here"}><p>Messages from customers and staff come here.</p></Empty>}</Panel>
    </>
  );
}
