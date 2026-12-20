import { Tag } from "@/components/care";
import { ShareCode } from "@/components/order-actions";
import { Empty, PageHead, Panel } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { myPoints } from "@/server/read";

export default async function Rewards() {
  const { user, db, settings: s } = await page("customer", "/app/rewards");
  const list = await myPoints(db, user.id);
  return (
    <>
      <PageHead title="Rewards" />
      <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-5">
          <Tag>
            <p className="text-center">Your points</p>
            <p className="num wide text-center text-6xl font-semibold">{user.points}</p>
            <p className="narrow mt-1 text-center text-ink-2">Worth {rupees(user.points * s.pointValue)}. Switch on points when you book. You earn {s.pointsPer100} for every ₹100.</p>
          </Tag>
          {s.referralPoints > 0 && (
            <Panel title="Invite a friend">
              <p className="mb-3 text-ink-2">You both get {s.referralPoints} points after their first order.</p>
              <p className="wide mb-4 rounded-xl border-2 border-dashed border-stitch py-3 text-center text-2xl font-semibold">{user.referralCode}</p>
              <ShareCode code={user.referralCode} points={s.referralPoints} />
            </Panel>
          )}
        </div>
        <Panel title="Points history">
          {list.length ? <ul className="divide-y divide-line">{list.map((p) => <li key={p.id} className="flex items-baseline justify-between gap-4 py-3"><span><span className="block">{p.reason}</span><span className="num text-[0.95rem] text-ink-2">{fmtDate(p.createdAt)}</span></span><span className={`num font-semibold ${p.delta > 0 ? "text-green" : "text-ink-2"}`}>{p.delta > 0 ? `+${p.delta}` : `−${-p.delta}`}</span></li>)}</ul>
            : <Empty icon="done" title="No points yet"><p>You earn points when an order is delivered and paid.</p></Empty>}
        </Panel>
      </div>
    </>
  );
}
