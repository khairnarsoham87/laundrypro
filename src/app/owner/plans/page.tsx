import { and, asc, eq, sql } from "drizzle-orm";
import { savePlanAction, switchPlanAction } from "@/actions/owner";
import { FormDialog, ToggleAction, type FieldSpec } from "@/components/forms";
import { Empty, PageHead, Panel } from "@/components/ui";
import { memberships, plans } from "@/db/schema";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";

const FIELDS: FieldSpec[] = [
  { name: "name", label: "Plan name", half: true }, { name: "price", label: "Price", type: "money", half: true }, { name: "description", label: "Short description", optional: true }, { name: "days", label: "Number of days", type: "int", half: true }, { name: "discountPercent", label: "Percent off each order", type: "int", half: true },
  { name: "pointsTimes", label: "Reward points, times", type: "int", half: true, hint: "1 is the normal amount. 2 is double." }, { name: "freeDelivery", label: "Free pickup and delivery", type: "switch" },
];
export default async function Plans() {
  const { db } = await page("owner", "/owner/plans");
  const list = await db.select({ p: plans, members: sql<number>`count(${memberships.id})::int` }).from(plans).leftJoin(memberships, and(eq(memberships.planId, plans.id), eq(memberships.status, "active"), sql`${memberships.endsAt} > now()`)).groupBy(plans.id).orderBy(asc(plans.price));
  return (
    <>
      <PageHead title="Membership plans"><FormDialog button="Add a plan" title="Add a plan" wide action={savePlanAction} submit="Add plan" success="Plan added" fields={FIELDS} values={{ days: 30, discountPercent: 10, pointsTimes: 1, freeDelivery: true, description: "" }} /></PageHead>
      {list.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map(({ p, members }) => (
            <li key={p.id} className="sheet flex flex-col p-5"><div className="flex items-start justify-between gap-3"><h2 className="text-xl">{p.name}</h2><ToggleAction on={p.active} label={`Offer ${p.name}`} action={switchPlanAction.bind(null, p.id)} /></div>
              <p className="num mt-1"><span className="text-2xl font-semibold">{rupees(p.price)}</span> <span className="text-ink-2">for {p.days} days</span></p>
              <p className="mt-2 grow text-ink-2">{p.discountPercent}% off{p.freeDelivery && ", free delivery"}{p.pointsTimes > 1 && `, ${p.pointsTimes} times the points`}. {p.description}</p>
              <div className="mt-4 flex items-center justify-between"><p className="num">{members} active {members === 1 ? "member" : "members"}</p><FormDialog look="soft" button="Change" title={`Change ${p.name}`} wide action={savePlanAction} hidden={{ id: p.id }} submit="Save" success="Plan saved" fields={FIELDS} values={p} /></div></li>
          ))}
        </ul>
      ) : <Panel><Empty icon="shirt" title="No plans yet"><p>A plan gives regular customers a lower price and brings steady income.</p></Empty></Panel>}
      <p className="mt-4 text-ink-2">A change in discount applies to new orders of current members too.</p>
    </>
  );
}
