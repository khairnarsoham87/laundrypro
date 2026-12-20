import { desc } from "drizzle-orm";
import { saveCouponAction, switchCouponAction } from "@/actions/owner";
import { FormDialog, ToggleAction, type FieldSpec } from "@/components/forms";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { coupons } from "@/db/schema";
import { addDays, fmtDay, today } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";

const FIELDS: FieldSpec[] = [
  { name: "code", label: "Code", half: true, placeholder: "FRESH20" }, { name: "title", label: "What the customer sees", half: true, placeholder: "20% off, up to ₹150" },
  { name: "kind", label: "Type", type: "select", half: true, options: [{ value: "percent", label: "Percentage" }, { value: "flat", label: "Fixed amount" }] },
  { name: "percent", label: "Percent off", type: "int", half: true, when: ["kind", "percent"] }, { name: "flat", label: "Amount off", type: "money", half: true, when: ["kind", "flat"] },
  { name: "minOrder", label: "Smallest order", type: "money", half: true, hint: "0 means any order" }, { name: "maxDiscount", label: "Largest discount", type: "money", half: true, optional: true, when: ["kind", "percent"] },
  { name: "startsOn", label: "First day", type: "date", half: true }, { name: "endsOn", label: "Last day", type: "date", half: true }, { name: "perCustomer", label: "Uses per customer", type: "int", half: true }, { name: "usageLimit", label: "Total uses", type: "int", half: true, optional: true },
  { name: "firstOrderOnly", label: "Only for a first order", type: "switch" },
];
export default async function Coupons() {
  const { db } = await page("owner", "/owner/coupons");
  const list = await db.select().from(coupons).orderBy(desc(coupons.id));
  const day = today();
  return (
    <>
      <PageHead title="Coupons"><FormDialog button="Add a coupon" title="Add a coupon" wide action={saveCouponAction as never} submit="Add coupon" success="Coupon added" fields={FIELDS} values={{ kind: "percent", minOrder: 0, perCustomer: 1, startsOn: day, endsOn: addDays(day, 30), firstOrderOnly: false }} /></PageHead>
      {list.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.map((c) => {
            const state = !c.active ? "Off" : c.endsOn < day ? "Ended" : c.startsOn > day ? "Starts later" : c.usageLimit !== null && c.used >= c.usageLimit ? "Used up" : "Live";
            return (
              <li key={c.id} className="rounded-2xl border-2 border-dashed border-stitch bg-sheet p-5">
                <div className="flex items-start justify-between gap-3"><div><p className="wide text-xl font-semibold">{c.code}</p><p>{c.title}</p></div><ToggleAction on={c.active} label={`Coupon ${c.code}`} action={switchCouponAction.bind(null, c.id)} /></div>
                <p className="num mt-2 text-ink-2">{c.kind === "percent" ? `${c.value}% off` : `${rupees(c.value)} off`}{c.minOrder > 0 && ` from ${rupees(c.minOrder)}`}{c.maxDiscount !== null && `, up to ${rupees(c.maxDiscount)}`}. {fmtDay(c.startsOn)} to {fmtDay(c.endsOn)}.{c.firstOrderOnly && " First order only."}</p>
                <div className="mt-3 flex items-center justify-between gap-3"><p className="num flex items-center gap-2"><Badge tone={state === "Live" ? "green" : "grey"}>{state}</Badge>Used {c.used}{c.usageLimit !== null && ` of ${c.usageLimit}`}</p>
                  <FormDialog look="soft" button="Change" title={`Change ${c.code}`} wide action={saveCouponAction as never} hidden={{ id: c.id }} submit="Save" success="Coupon saved" fields={FIELDS} values={{ ...c, percent: c.kind === "percent" ? c.value : null, flat: c.kind === "flat" ? c.value : null, createdAt: undefined }} /></div>
              </li>
            );
          })}
        </ul>
      ) : <Panel><Empty icon="tag" title="No coupons yet"><p>Make one for a festival, or to bring back old customers.</p></Empty></Panel>}
    </>
  );
}
