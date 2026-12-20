import { removeCategoryAction, saveCategoryAction, saveServiceAction, starterAction, switchServiceAction } from "@/actions/owner";
import { Care, CARE_NAMES } from "@/components/care";
import { ActionButton, FormDialog, ToggleAction, type FieldSpec } from "@/components/forms";
import { Badge, Empty, PageHead, Panel } from "@/components/ui";
import { qtyLabel, rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { getCatalog } from "@/server/catalog";

const CATEGORY: FieldSpec[] = [{ name: "name", label: "Category name" }, { name: "icon", label: "Symbol", type: "select", options: CARE_NAMES.map(([value, label]) => ({ value, label })) }];
export default async function Services() {
  const { db } = await page("owner", "/owner/services");
  const catalog = await getCatalog(db, true);
  const fields: FieldSpec[] = [
    { name: "name", label: "Service name", half: true }, { name: "category", label: "Category", type: "select", half: true, options: catalog.map((c) => ({ value: String(c.id), label: c.name })) },
    { name: "description", label: "Short description", optional: true }, { name: "unit", label: "Priced by", type: "select", half: true, options: [{ value: "kg", label: "Weight, per kg" }, { value: "piece", label: "Count, per piece" }] },
    { name: "price", label: "Price", type: "money", half: true }, { name: "minKg", label: "Smallest load", type: "kg", half: true, when: ["unit", "kg"], hint: "Less than this is charged as this." }, { name: "minPieces", label: "Smallest count", type: "int", half: true, when: ["unit", "piece"] },
    { name: "hours", label: "Hours needed", type: "int", half: true, hint: "24 is one day." },
  ];
  return (
    <>
      <PageHead title="Services and prices">
        <FormDialog look={catalog.length ? "line" : "primary"} button="Add a category" title="Add a category" action={saveCategoryAction} submit="Add category" success="Category added" fields={CATEGORY} values={{ icon: "tub" }} />
        {catalog.length > 0 && <FormDialog button="Add a service" title="Add a service" wide action={saveServiceAction as never} submit="Add service" success="Service added" fields={fields} values={{ category: catalog[0].id, unit: "piece", description: "", minKg: 1000, minPieces: 1, hours: 48 }} />}
      </PageHead>
      {catalog.length === 0 && <Panel><Empty icon="tub" title="No services yet"><p>Begin with a ready price list, or add your own categories.</p><ActionButton action={starterAction} success="Price list added. Change any price you like.">Use the ready price list</ActionButton></Empty></Panel>}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {catalog.map((c) => (
          <Panel key={c.id} title={<span className="flex items-center gap-2"><Care name={c.icon} className="size-6 text-neel-text" />{c.name}</span>}
            action={<div className="flex"><FormDialog look="ghost" button="Rename" title="Change category" action={saveCategoryAction} hidden={{ id: c.id }} submit="Save" success="Category saved" fields={CATEGORY} values={{ name: c.name, icon: c.icon }} />{c.services.length === 0 && <ActionButton look="ghost" action={removeCategoryAction.bind(null, c.id)} success="Category removed">Remove</ActionButton>}</div>}>
            {c.services.length ? (
              <ul className="divide-y divide-line">
                {c.services.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 grow"><p className="font-medium">{s.name}{!s.active && <Badge tone="grey" className="ml-2">Not offered</Badge>}</p><p className="num text-[0.95rem] text-ink-2">{rupees(s.price)} per {s.unit}, {s.hours} hours{s.minQty > 1 && `, from ${qtyLabel(s.minQty, s.unit)}`}</p></div>
                    <FormDialog look="ghost" button="Change" title={`Change ${s.name}`} wide action={saveServiceAction as never} hidden={{ id: s.id }} submit="Save" success="Service saved" fields={fields} values={{ name: s.name, category: s.categoryId, description: s.description, unit: s.unit, price: s.price, minKg: s.unit === "kg" ? s.minQty : 1000, minPieces: s.unit === "piece" ? s.minQty : 1, hours: s.hours }} />
                    <ToggleAction on={s.active} label={`Offer ${s.name}`} action={switchServiceAction.bind(null, s.id)} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-ink-2">No services in this category.</p>}
          </Panel>
        ))}
      </div>
      {catalog.length > 0 && <p className="mt-4 text-ink-2">A new price applies to new orders. Orders already booked keep their price.</p>}
    </>
  );
}
