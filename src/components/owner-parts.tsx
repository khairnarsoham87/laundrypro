"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { addStaffAction, assignAction, checkPaymentAction, readyAction, recordPaymentAction, resetPasswordAction, reweighAction, startAction } from "@/actions/owner";
import type { OrderStatus, PayMethod } from "@/db/schema";
import { rupees } from "@/lib/money";
import { ActionButton, Modal, SpecForm, Spinner, useAct, type FieldSpec } from "./forms";
import { Badge, Button, inputClass, Note, type Look } from "./ui";

export type Rider = { id: number; name: string; area: string; available: boolean; open: number };

export function AssignButton({ orderId, kind, riders, again, pincode, look }: { orderId: number; kind: "pickup" | "delivery"; riders: Rider[]; again?: boolean; pincode: string; look?: Look }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(0);
  const { act, busy, error } = useAct();
  const send = (id: number | "auto") => act(() => assignAction(orderId, id), { success: (name) => `Given to ${name}`, quiet: true, done: () => setOpen(false) });
  const near = (r: Rider) => r.area.includes(pincode);
  const list = [...riders].sort((a, b) => Number(b.available) - Number(a.available) || Number(near(b)) - Number(near(a)) || a.open - b.open);
  return (
    <>
      <Button look={look ?? (again ? "line" : "primary")} onClick={() => { setPick(0); setOpen(true); }}>{again ? "Give to someone else" : `Assign ${kind}`}</Button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title={kind === "pickup" ? "Who will pick up?" : "Who will deliver?"}>
        {list.length ? (
          <div role="radiogroup" aria-label="Delivery staff" className="grid gap-2">
            {list.map((r) => (
              <button key={r.id} type="button" role="radio" aria-checked={pick === r.id} onClick={() => setPick(r.id)} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-line-strong px-4 py-2 text-left hover:bg-steam aria-checked:border-neel aria-checked:bg-neel aria-checked:text-on-neel">
                <span><span className="block font-medium">{r.name}</span><span className="block text-[0.95rem] opacity-80">{r.open ? `${r.open} open ${r.open === 1 ? "trip" : "trips"}` : "No open trips"}{near(r) && ", covers this pincode"}</span></span>
                {!r.available && <Badge tone="grey">Off duty</Badge>}
              </button>
            ))}
          </div>
        ) : <Note>Add a delivery person first, on the Delivery staff page.</Note>}
        {error && <p role="alert" className="mt-3 font-medium text-red">{error}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button look="soft" disabled={busy || !list.length} onClick={() => send("auto")}>Choose for me</Button>
          <Button disabled={busy || !pick} onClick={() => send(pick)}>{busy && <Spinner />}Assign</Button>
        </div>
      </Modal>
    </>
  );
}

/** The one thing to do next with an order. Shown in lists and on the order page. */
export function NextStep({ order, riders, look }: { order: { id: number; status: OrderStatus; pincode: string }; riders: Rider[]; look?: Look }) {
  switch (order.status) {
    case "placed": return <AssignButton orderId={order.id} kind="pickup" riders={riders} pincode={order.pincode} look={look} />;
    case "ready": return <AssignButton orderId={order.id} kind="delivery" riders={riders} pincode={order.pincode} look={look} />;
    case "picked_up": return <ActionButton look={look} action={startAction.bind(null, order.id)} success="Laundry started">Start laundry</ActionButton>;
    case "processing": return <ActionButton look={look} action={readyAction.bind(null, order.id)} success="Marked as ready">Mark ready</ActionButton>;
    default: return null;
  }
}

export function ReweighButton({ orderId, items }: { orderId: number; items: { id: number; name: string; unit: "kg" | "piece"; qty: number }[] }) {
  const [open, setOpen] = useState(false);
  const fields: FieldSpec[] = items.map((i) => ({ name: String(i.id), label: i.name, type: i.unit === "kg" ? "kg" : "int", half: true }));
  const save = (v: Record<string, number | undefined>) => reweighAction(orderId, items.map((i) => ({ id: i.id, qty: v[i.id] as number })));
  return (
    <>
      <Button look="line" onClick={() => setOpen(true)}>Correct weight or count</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Correct weight or count">
        <p className="mb-4 text-ink-2">The bill changes at once and the customer is told.</p>
        <SpecForm fields={fields} values={Object.fromEntries(items.map((i) => [String(i.id), i.qty]))} action={save as never} submit="Save" success="Bill updated" done={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** Shows a one-time password. It is never stored, so it can be seen only now. */
function PasswordBox({ name, phone, password }: { name: string; phone?: string; password: string }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/login\n${phone ? `Mobile: ${phone}\n` : ""}Password: ${password}`); toast.success("Login details copied"); } catch { toast.error("Could not copy. Write it down."); }
  };
  return (
    <div>
      <p>Give this one-time password to {name}. They choose their own password when they log in.</p>
      <p className="num wide my-4 rounded-xl border-2 border-dashed border-stitch py-4 text-center text-2xl font-semibold tracking-wider! select-all">{password}</p>
      <p className="mb-4 text-ink-2">You cannot see it again after you close this.</p>
      <Button onClick={copy}>Copy login details</Button>
    </div>
  );
}

const STAFF_FIELDS: FieldSpec[] = [
  { name: "name", label: "Full name", half: true }, { name: "phone", label: "Mobile number", type: "tel", half: true }, { name: "vehicle", label: "Vehicle", optional: true, half: true, placeholder: "Scooter, number plate" },
  { name: "perTrip", label: "Pay for each trip", type: "money", half: true }, { name: "area", label: "Pincodes or areas", optional: true, hint: "Separate with commas. Used to choose the nearest person." },
];
export function AddStaff() {
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState<{ name: string; phone: string; password: string } | null>(null);
  const add = async (v: { name: string; phone: string; vehicle: string; area: string; perTrip: number }) => {
    const r = await addStaffAction(v);
    if (r.ok) setMade({ name: v.name, phone: v.phone, password: r.data.password });
    return r;
  };
  return (
    <>
      <Button onClick={() => { setMade(null); setOpen(true); }}>Add a person</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={made ? `${made.name} is added` : "Add a delivery person"}>
        {made ? <PasswordBox {...made} /> : <SpecForm fields={STAFF_FIELDS} action={add as never} submit="Add person" values={{ vehicle: "", area: "" }} />}
      </Modal>
    </>
  );
}
export function ResetPassword({ userId, name }: { userId: number; name: string }) {
  const [password, setPassword] = useState("");
  const reset = async () => { const r = await resetPasswordAction(userId); if (r.ok) setPassword(r.data); return r; };
  return (
    <>
      <ActionButton look="line" action={reset} confirm={{ title: `New password for ${name}?`, body: "The old password stops working and they are logged out everywhere.", yes: "Make new password" }}>New password</ActionButton>
      <Modal open={!!password} onClose={() => setPassword("")} title="One-time password"><PasswordBox name={name} password={password} /></Modal>
    </>
  );
}

export function PaymentCheck({ id, amount }: { id: number; amount: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton action={() => checkPaymentAction(id, true, "")} success="Payment confirmed" confirm={{ title: `Did ${rupees(amount)} reach your bank?`, body: "Check the reference number in your bank or UPI app first. The customer is told that the payment is confirmed.", yes: "Yes, it is there" }}>Confirm</ActionButton>
      <ActionButton look="line" action={(note) => checkPaymentAction(id, false, note)} success="Customer told" ask={{ label: "Message to the customer", optional: true, options: ["Reference number not found", "Amount does not match"] }} confirm={{ title: "Payment not found?", body: "The customer is asked to check the number and send it again.", yes: "Not found", danger: true }}>Not found</ActionButton>
    </div>
  );
}

const METHODS = [{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "online", label: "Card or online" }];
export function RecordPayment({ orderId, membershipId, due, label = "Record payment", look }: { orderId?: number; membershipId?: number; due: number; label?: string; look?: Look }) {
  const [open, setOpen] = useState(false);
  const save = (v: { amount?: number; method: PayMethod }) => recordPaymentAction({ orderId, membershipId, ...v });
  return (
    <>
      <Button look={look} onClick={() => setOpen(true)}>{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Record ${rupees(due)}`}>
        <p className="mb-4 text-ink-2">Use this when you have already received the money.</p>
        <SpecForm action={save as never} submit="Record payment" success="Payment recorded" values={{ amount: due, method: "cash" }} done={() => setOpen(false)}
          fields={[...(orderId ? [{ name: "amount", label: "Amount received", type: "money", half: true } satisfies FieldSpec] : []), { name: "method", label: "How", type: "select", options: METHODS, half: true }]} />
      </Modal>
    </>
  );
}

export const PrintButton = ({ children }: { children: ReactNode }) => <Button look="line" onClick={() => window.print()}>{children}</Button>;
