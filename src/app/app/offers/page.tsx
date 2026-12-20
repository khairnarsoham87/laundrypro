import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { fmtDay } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { liveCoupons } from "@/server/read";

export default async function Offers() {
  const { user, db } = await page("customer", "/app/offers");
  const list = await liveCoupons(db, user.id);
  return (
    <>
      <PageHead title="Offers" />
      {list.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-stitch bg-sheet p-5">
              <div className="min-w-0"><p className="wide text-2xl font-semibold">{c.code}</p><p className="text-lg">{c.title}</p><p className="text-ink-2">{c.open ? `Until ${fmtDay(c.endsOn)}` : `Starts ${fmtDay(c.startsOn)}`}{c.minOrder > 0 && `, on orders from ${rupees(c.minOrder)}`}</p></div>
              {c.open && <ButtonLink look="soft" href={`/app/book?coupon=${c.code}`}>Use it</ButtonLink>}
            </li>
          ))}
        </ul>
      ) : <Empty icon="tag" title="No offers right now"><p>New offers appear here. You also earn points on every order.</p><ButtonLink look="soft" href="/app/rewards">See rewards</ButtonLink></Empty>}
    </>
  );
}
