import { cancelPlanAction, joinPlanAction } from "@/actions/customer";
import { ActionButton } from "@/components/forms";
import { UpiForm } from "@/components/order-actions";
import { buttonClass, Empty, Note, PageHead, Panel } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { upiLink, upiQr } from "@/lib/upi";
import { getPlans } from "@/server/catalog";
import { myPlans, submittedFor } from "@/server/read";

export default async function Plans() {
  const { user, db, settings: s } = await page("customer", "/app/plans");
  const [plans, mine] = await Promise.all([getPlans(db), myPlans(db, user.id)]);
  const pending = mine.find((x) => x.m.status === "pending");
  const active = mine.filter((x) => x.m.status === "active" && x.m.endsAt! > new Date()).reverse();
  const checking = pending ? await submittedFor(db, pending.m.id) : false;
  const pay = pending && s.upiId ? { upiId: s.upiId, name: s.businessName, amount: pending.plan.price, note: `${pending.plan.name} plan` } : null;
  return (
    <>
      <PageHead title="Membership plans" />
      {active.map(({ m, plan }) => <Note key={m.id} tone="green" className="mb-4">{plan.name} is yours {m.startsAt! > new Date() ? `from ${fmtDate(m.startsAt!)} ` : ""}until {fmtDate(m.endsAt!)}.</Note>)}
      {pending && (
        <Panel title={`Pay for ${pending.plan.name}`} className="mb-6">
          {checking ? <Note tone="marigold">We are checking your payment of {rupees(pending.plan.price)}. The plan starts as soon as we find it.</Note> : (
            <div className="grid items-start gap-6 sm:grid-cols-[14rem_minmax(0,1fr)]">
              {pay && (
                <div className="flex flex-col items-center gap-2 rounded-xl bg-sheet-2 p-4 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- made on the server for this payment */}
                  <img src={await upiQr(pay)} alt={`UPI QR code to pay ${rupees(pending.plan.price)}`} width={180} height={180} className="rounded-lg bg-white p-2" />
                  <p className="text-[0.95rem] break-all">{s.upiId}</p>
                  <a href={upiLink(pay)} className={buttonClass("primary", "w-full sm:hidden")}>Open my UPI app</a>
                </div>
              )}
              <div className="space-y-4">
                <p>{pay ? `Pay ${rupees(pending.plan.price)} by UPI and type the reference number, or give cash to the laundry.` : `Give ${rupees(pending.plan.price)} in cash to the laundry. The plan starts when they record it.`}</p>
                {pay && <UpiForm membershipId={pending.m.id} photo={false} />}
                <ActionButton look="ghost" action={cancelPlanAction.bind(null, pending.m.id)} success="Request cancelled">Cancel this request</ActionButton>
              </div>
            </div>
          )}
        </Panel>
      )}
      {plans.length ? (
        <ul className="grid gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <li key={p.id} className="sheet flex flex-col p-5">
              <h2 className="text-xl">{p.name}</h2>
              <p className="num mt-2"><span className="wide text-3xl font-semibold">{rupees(p.price)}</span> <span className="text-ink-2">for {p.days} days</span></p>
              <p className="mt-2 text-ink-2">{p.description}</p>
              <ul className="my-4 grow space-y-1.5">
                {[p.discountPercent > 0 && `${p.discountPercent}% off every order`, p.freeDelivery && "Free pickup and delivery", p.pointsTimes > 1 && `${p.pointsTimes} times the reward points`].filter(Boolean).map((t) => <li key={String(t)} className="flex gap-2"><span aria-hidden="true" className="mt-2.5 h-0 w-4 shrink-0 border-t-2 border-dashed border-stitch" />{t}</li>)}
              </ul>
              <ActionButton look="soft" disabled={!!pending} action={joinPlanAction.bind(null, p.id)} success="Plan chosen. Pay to start it.">{active.length ? "Add after my plan" : "Choose plan"}</ActionButton>
            </li>
          ))}
        </ul>
      ) : <Empty icon="tag" title="No plans yet"><p>The laundry has not added plans.</p></Empty>}
    </>
  );
}
