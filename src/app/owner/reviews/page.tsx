import { and, desc, eq, isNull, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import Link from "next/link";
import { answerReviewAction, showReviewAction } from "@/actions/owner";
import { BarList } from "@/components/charts";
import { Tabs } from "@/components/filters";
import { FormDialog, ToggleAction } from "@/components/forms";
import { Empty, PageHead, Panel, Stars } from "@/components/ui";
import { orders, reviews, users } from "@/db/schema";
import { fmtDate } from "@/lib/dates";
import { page } from "@/lib/session";

export default async function Reviews({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show = "all" } = await searchParams;
  const { db } = await page("owner", "/owner/reviews");
  const rider = alias(users, "rider");
  const [list, spread] = await Promise.all([
    db.select({ r: reviews, name: users.name, number: orders.number, rider: rider.name }).from(reviews).innerJoin(users, eq(users.id, reviews.customerId)).innerJoin(orders, eq(orders.id, reviews.orderId)).leftJoin(rider, eq(rider.id, reviews.staffId))
      .where(show === "low" ? lte(reviews.rating, 3) : show === "open" ? and(isNull(reviews.reply), sql`${reviews.comment} <> ''`) : undefined).orderBy(desc(reviews.createdAt)).limit(60),
    db.select({ rating: reviews.rating, n: sql<number>`count(*)::int` }).from(reviews).groupBy(reviews.rating),
  ]);
  const total = spread.reduce((a, s) => a + s.n, 0);
  const avg = total ? spread.reduce((a, s) => a + s.n * s.rating, 0) / total : 0;
  return (
    <>
      <PageHead title="Reviews" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="order-2 min-w-0 lg:order-1">
          <Tabs label="Reviews" now={show} tabs={[{ key: "all", label: "All", href: "/owner/reviews" }, { key: "open", label: "No reply yet", href: "/owner/reviews?show=open" }, { key: "low", label: "3 stars or less", href: "/owner/reviews?show=low" }]} />
          <Panel>
            {list.length ? <ul className="divide-y divide-line">{list.map(({ r, name, number, rider: staffName }) => (
              <li key={r.orderId} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-3"><Stars value={r.rating} /><span className="font-medium">{name}</span></div><Link className="num text-neel-text hover:underline" href={`/owner/orders/${r.orderId}`}>{number}</Link></div>
                {r.comment && <p className="mt-1.5">{r.comment}</p>}
                <p className="num mt-1 text-[0.95rem] text-ink-2">{fmtDate(r.createdAt)}{r.staffRating && staffName && `. ${staffName}: ${r.staffRating} of 5`}</p>
                {r.reply && <p className="mt-2 border-l-2 border-dashed border-stitch pl-4 text-ink-2">{r.reply}</p>}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3"><FormDialog look="soft" button={r.reply ? "Change reply" : "Reply"} title={`Reply to ${name}`} action={answerReviewAction} hidden={{ orderId: r.orderId }} submit="Send reply" success="Reply sent" values={{ reply: r.reply }} fields={[{ name: "reply", label: "Your reply", type: "textarea" }]} />
                  <label className="flex items-center gap-3 text-ink-2">Show on the home page<ToggleAction on={r.visible} label={`Show the review of ${name}`} action={showReviewAction.bind(null, r.orderId)} /></label></div>
              </li>
            ))}</ul> : <Empty icon="done" title={show === "all" ? "No reviews yet" : "Nothing here"}><p>{show === "all" ? "Customers can review an order after it is completed." : "Every review in this group is taken care of."}</p></Empty>}
          </Panel>
        </div>
        <Panel title="Rating" className="order-1 lg:order-2">{total ? <><p className="num wide text-4xl font-semibold">{avg.toFixed(1)}</p><p className="mb-4 text-ink-2">from {total} {total === 1 ? "review" : "reviews"}</p><BarList empty="" rows={[5, 4, 3, 2, 1].map((s) => { const n = spread.find((x) => x.rating === s)?.n ?? 0; return { label: `${s} ${s === 1 ? "star" : "stars"}`, value: n, text: String(n) }; })} /></> : <p className="text-ink-2">No ratings yet.</p>}</Panel>
      </div>
    </>
  );
}
