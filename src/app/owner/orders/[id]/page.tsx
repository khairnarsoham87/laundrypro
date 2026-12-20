import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelOrderAction } from "@/actions/customer";
import { newCodeAction, refundAction } from "@/actions/owner";
import { ActionButton, FormDialog } from "@/components/forms";
import { ItemsBill, mapLink, METHOD, PhotoStrip, StageLine, Timeline } from "@/components/order-parts";
import { AssignButton, NextStep, PaymentCheck, RecordPayment, ReweighButton } from "@/components/owner-parts";
import { Badge, buttonClass, Note, PageHead, Pairs, Panel, PayBadge, Stars, StatusBadge } from "@/components/ui";
import { fmtDay, fmtStamp, slotLabel } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { CAN_REWEIGH, OWNER_CAN_CANCEL, payState, TASK_LABEL } from "@/lib/status";
import { listRiders } from "@/server/owner-read";
import { fullOrder } from "@/server/read";
import { MAX_OTP_TRIES } from "@/server/tasks";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { db } = await page("owner", `/owner/orders/${id}`);
  const [f, riders] = await Promise.all([fullOrder(db, id), listRiders(db)]);
  if (!f) notFound();
  const o = f.order;
  const { due, refund } = payState(o);
  const current = f.trips.find((t) => ["assigned", "accepted", "on_way"].includes(t.task.status));
  const locked = o.otpTries >= MAX_OTP_TRIES && o.status === "out_for_delivery";
  return (
    <>
      <PageHead back={{ href: "/owner/orders", label: "orders" }} title={o.number}><StatusBadge status={o.status} />{o.status !== "cancelled" && <PayBadge order={o} />}{o.express && <Badge tone="marigold">Express</Badge>}</PageHead>
      {o.status === "cancelled" ? <Note tone="red" className="mb-5">Cancelled. {o.cancelReason}</Note> : (
        <Panel className="mb-5 py-6!">
          <StageLine status={o.status} />
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-ink-2">{current ? <>{current.name} has the {current.task.kind}. <span className="text-ink">{current.task.status === "assigned" ? "Waiting for an answer" : TASK_LABEL[current.task.status]}</span></> : o.status === "completed" ? `Completed ${o.completedAt ? fmtStamp(o.completedAt) : ""}` : o.status === "delivered" ? "Delivered. Collect the payment to finish." : "Next step"}</p>
            <div className="flex flex-wrap gap-2">
              <NextStep order={{ id: o.id, status: o.status, pincode: o.address.pincode }} riders={riders} />
              {current && o.status !== "out_for_delivery" && <AssignButton again orderId={o.id} kind={current.task.kind} riders={riders.filter((r) => r.id !== current.task.staffId)} pincode={o.address.pincode} />}
            </div>
          </div>
          {locked && <Note tone="red" className="mt-4"><p className="mb-3">The delivery code is locked after {MAX_OTP_TRIES} wrong tries. Talk to the delivery person, then make a new code. The customer sees it in the app.</p><ActionButton action={newCodeAction.bind(null, o.id)} success="New code made">Make a new code</ActionButton></Note>}
        </Panel>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-5">
          <Panel title="Bill" action={<a className="inline-flex min-h-11 items-center text-neel-text hover:underline" href={`/api/invoice/${o.id}`}>Download {o.weighed ? "invoice" : "estimate"}</a>}>
            <ItemsBill order={o} items={f.items} />
            {CAN_REWEIGH.includes(o.status) && <div className="mt-4"><ReweighButton orderId={o.id} items={f.items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, qty: i.actualQty ?? i.qty }))} /></div>}
          </Panel>
          <Panel title="Payments" action={due > 0 && o.weighed && <RecordPayment look="soft" orderId={o.id} due={due} />}>
            {refund > 0 && (
              <Note tone="red" className="mb-4"><p className="mb-3">{rupees(refund)} has to go back to the customer. Send it from your bank or UPI app, then record it here.</p>
                <FormDialog button="Record refund" title="Record a refund" action={refundAction} hidden={{ orderId: o.id }} submit="Record refund" success="Refund recorded" values={{ amount: refund, method: "upi", note: "" }}
                  fields={[{ name: "amount", label: "Amount sent", type: "money", half: true }, { name: "method", label: "How", type: "select", half: true, options: Object.entries(METHOD).map(([value, label]) => ({ value, label })) }, { name: "note", label: "Reference or note", optional: true }]} /></Note>
            )}
            {f.payments.length ? (
              <ul className="divide-y divide-line">
                {f.payments.map((p) => (
                  <li key={p.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-3"><span>{p.kind === "refund" ? "Refund, " : ""}{METHOD[p.method]}{p.reference && <span className="num text-ink-2"> {p.reference}</span>}<span className="num block text-[0.95rem] text-ink-2">{fmtStamp(p.createdAt)}{p.note && `, ${p.note}`}</span></span>
                      <span className="flex items-center gap-2">{p.status !== "verified" && <Badge tone={p.status === "submitted" ? "marigold" : "red"}>{p.status === "submitted" ? "To check" : "Not found"}</Badge>}<span className="num font-semibold">{p.kind === "refund" ? "−" : ""}{rupees(p.amount)}</span></span></div>
                    {p.status === "submitted" && <div className="mt-3"><PaymentCheck id={p.id} amount={p.amount} /></div>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-ink-2">{o.weighed ? "Nothing paid yet." : "The customer pays after pickup."}</p>}
          </Panel>
          {f.photos.length > 0 && <Panel title="Photos"><PhotoStrip photos={f.photos} /></Panel>}
          <Panel title="What happened"><Timeline events={f.events} /></Panel>
        </div>
        <div className="grid gap-5">
          <Panel title="Customer">
            <p className="text-lg font-medium"><Link href={`/owner/customers/${f.customer.id}`} className="text-neel-text hover:underline">{f.customer.name}</Link></p>
            <p className="num text-ink-2">{f.customer.phone}</p>
            <p className="mt-3">{o.address.line1}</p><p className="text-ink-2">{o.address.landmark && `${o.address.landmark}, `}{o.address.city} {o.address.pincode}</p>
            <div className="mt-4 flex flex-wrap gap-2"><a className={buttonClass("soft")} href={`tel:${f.customer.phone}`}>Call</a><a className={buttonClass("soft")} target="_blank" rel="noreferrer" href={mapLink(o.address, false)}>Map</a></div>
          </Panel>
          <Panel title="Details"><Pairs rows={[
            ["Pickup", <>{fmtDay(o.pickupDate)}<br />{slotLabel(o.pickupSlot)}</>], ["Delivery", <>{fmtDay(o.deliveryDate)}<br />{slotLabel(o.deliverySlot)}</>], ["Wants to pay by", METHOD[o.payMethod]], ["Booked", fmtStamp(o.createdAt)], !!o.notes && ["Note", o.notes],
          ]} /></Panel>
          {f.trips.length > 0 && <Panel title="Trips"><ul className="divide-y divide-line">{f.trips.map(({ task: t, name }) => <li key={t.id} className="flex items-baseline justify-between gap-3 py-2"><span><Link href={`/owner/staff/${t.staffId}`} className="hover:underline">{name}</Link><span className="block text-[0.95rem] text-ink-2">{t.kind === "pickup" ? "Pickup" : "Delivery"}{t.reason && `: ${t.reason}`}</span></span><Badge tone={t.status === "done" ? "green" : t.status === "rejected" ? "red" : t.status === "cancelled" ? "grey" : "neel"}>{t.status === "assigned" ? "Not answered" : TASK_LABEL[t.status]}</Badge></li>)}</ul></Panel>}
          {f.review && <Panel title="Review"><Stars value={f.review.rating} /><p className="mt-1">{f.review.comment}</p><Link href="/owner/reviews" className="mt-2 inline-block text-neel-text hover:underline">Reply on the reviews page</Link></Panel>}
          {OWNER_CAN_CANCEL.includes(o.status) && (
            <ActionButton look="danger" className="justify-self-start" action={cancelOrderAction.bind(null, o.id)} success="Order cancelled" ask={{ label: "Reason for the customer", options: ["Customer asked", "Cannot clean this item", "Address not covered"] }} confirm={{ title: "Cancel this order?", body: o.paid ? `The customer paid ${rupees(o.paid)}. You will have to send it back.` : "The customer is told, and used points go back.", yes: "Cancel order", danger: true }}>Cancel order</ActionButton>
          )}
        </div>
      </div>
    </>
  );
}
