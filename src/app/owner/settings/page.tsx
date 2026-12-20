import { resetDemoAction, saveSettingsAction } from "@/actions/owner";
import { ActionButton, SpecForm, type FieldSpec } from "@/components/forms";
import { HoursForm } from "@/components/hours-form";
import { PageHead, Panel } from "@/components/ui";
import { isDemo, page } from "@/lib/session";

const BUSINESS: FieldSpec[] = [
  { name: "businessName", label: "Business name", half: true }, { name: "tagline", label: "One line about you", half: true, optional: true }, { name: "phone", label: "Phone", type: "tel", half: true, optional: true }, { name: "email", label: "Email", type: "email", half: true, optional: true },
  { name: "address", label: "Address", optional: true, hint: "Printed on invoices and on the website." }, { name: "gstin", label: "GSTIN", half: true, optional: true },
];
const MONEY: FieldSpec[] = [
  { name: "upiId", label: "UPI ID", half: true, optional: true, hint: "Customers pay to this ID. Check it twice." }, { name: "taxRate", label: "GST percent", type: "int", half: true, hint: "0 if you do not charge GST" }, { name: "deliveryFee", label: "Pickup and delivery fee", type: "money", half: true }, { name: "freeDeliveryAbove", label: "Free from this amount", type: "money", half: true, hint: "0 means never free" },
  { name: "expressPercent", label: "Express, percent extra", type: "int", half: true },
];
const REWARDS: FieldSpec[] = [{ name: "pointsPer100", label: "Points for every ₹100", type: "int", half: true }, { name: "pointValue", label: "Value of one point", type: "money", half: true }, { name: "referralPoints", label: "Points for inviting a friend", type: "int", half: true, hint: "Both people get this." }];
const AREA: FieldSpec[] = [{ name: "autoAssign", label: "Choose delivery staff automatically", type: "switch", hint: "Picks someone free, near the pincode, with the fewest trips." }, { name: "pincodeText", label: "Pincodes you serve", type: "textarea", optional: true, hint: "Separate with commas. Empty means everywhere." }];

export default async function SettingsPage() {
  const { settings: s } = await page("owner", "/owner/settings");
  const save = { action: saveSettingsAction as never, submit: "Save", success: "Settings saved" };
  return (
    <>
      <PageHead title="Settings" />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title="Business"><SpecForm {...save} fields={BUSINESS} values={s as never} /></Panel>
        <Panel title="Money"><SpecForm {...save} fields={MONEY} values={s as never} /></Panel>
        <Panel title="Hours"><HoursForm slots={s.slots} closedDays={s.closedDays} /></Panel>
        <div className="grid grid-cols-1 gap-5">
          <Panel title="Delivery"><SpecForm {...save} fields={AREA} values={{ autoAssign: s.autoAssign, pincodeText: s.pincodes.join(", ") }} /></Panel>
          <Panel title="Rewards"><SpecForm {...save} fields={REWARDS} values={s as never} /></Panel>
        </div>
        {isDemo() && <Panel title="Demo data" className="xl:col-span-2"><p className="mb-4 text-ink-2">Puts the sample customers, orders and prices back as they were at the start. Everyone is logged out.</p><ActionButton look="danger" action={resetDemoAction} success="Sample data is fresh again" go="/login" confirm={{ title: "Start the demo again?", body: "Everything entered in this demo is erased.", yes: "Start again", danger: true }}>Start the demo again</ActionButton></Panel>}
      </div>
    </>
  );
}
