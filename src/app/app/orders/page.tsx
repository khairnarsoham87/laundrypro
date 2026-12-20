import { and, count, desc, eq, inArray, notInArray } from "drizzle-orm";
import { Tabs } from "@/components/filters";
import { OrderRow } from "@/components/order-parts";
import { ButtonLink, Empty, PageHead, Pager, Panel } from "@/components/ui";
import { orders } from "@/db/schema";
import { page } from "@/lib/session";
import { OPEN_STATUSES } from "@/lib/status";

const SIZE = 12;
export default async function Orders({ searchParams }: { searchParams: Promise<{ show?: string; page?: string }> }) {
  const q = await searchParams;
  const { user, db } = await page("customer", "/app/orders");
  const past = q.show === "past";
  const n = Math.max(1, Math.floor(Number(q.page)) || 1);
  const where = and(eq(orders.customerId, user.id), past ? notInArray(orders.status, OPEN_STATUSES) : inArray(orders.status, OPEN_STATUSES));
  const [list, [total]] = await Promise.all([db.select().from(orders).where(where).orderBy(desc(orders.id)).limit(SIZE).offset((n - 1) * SIZE), db.select({ n: count() }).from(orders).where(where)]);
  return (
    <>
      <PageHead title="My orders"><ButtonLink href="/app/book">Book a pickup</ButtonLink></PageHead>
      <Tabs label="Orders" now={past ? "past" : "open"} tabs={[{ key: "open", label: "In progress", href: "/app/orders" }, { key: "past", label: "Finished", href: "/app/orders?show=past" }]} />
      <Panel>
        {list.length ? <ul className="divide-y divide-line">{list.map((o) => <OrderRow key={o.id} order={o} href={`/app/orders/${o.id}`} />)}</ul>
          : <Empty icon="bag" title={past ? "No finished orders yet" : "Nothing in progress"}><p>{past ? "Orders appear here after delivery." : "Book a pickup and follow it here."}</p></Empty>}
        <Pager page={n} pages={Math.ceil(total.n / SIZE)} href={(p) => `/app/orders?${past ? "show=past&" : ""}page=${p}`} />
      </Panel>
    </>
  );
}
