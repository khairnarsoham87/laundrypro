import { count, desc } from "drizzle-orm";
import Link from "next/link";
import { Empty, PageHead, Pager, Panel } from "@/components/ui";
import { activity } from "@/db/schema";
import { fmtStamp } from "@/lib/dates";
import { page } from "@/lib/session";
import { pageNo } from "@/server/owner-read";

const SIZE = 40;
export default async function Activity({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const n = pageNo((await searchParams).page);
  const { db } = await page("owner", "/owner/activity");
  const [list, [total]] = await Promise.all([db.select().from(activity).orderBy(desc(activity.id)).limit(SIZE).offset((n - 1) * SIZE), db.select({ n: count() }).from(activity)]);
  return (
    <>
      <PageHead title="Activity log" />
      <Panel>
        {list.length ? <ul className="divide-y divide-line">{list.map((a) => <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 px-2 py-2.5"><span className="min-w-0"><span className="font-medium">{a.action}</span>{a.detail && <span className="text-ink-2">{". "}{a.url ? <Link href={a.url} className="text-neel-text hover:underline">{a.detail}</Link> : a.detail}</span>}</span><span className="num narrow text-ink-2">{a.actorName}, {fmtStamp(a.createdAt)}</span></li>)}</ul>
          : <Empty icon="tag" title="Nothing yet"><p>Changes to orders, money, prices and people are written here.</p></Empty>}
        <Pager page={n} pages={Math.ceil(total.n / SIZE)} href={(p) => `/owner/activity?page=${p}`} />
      </Panel>
    </>
  );
}
