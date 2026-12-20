import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { startTripAction } from "@/actions/rider";
import { ActionButton } from "@/components/forms";
import { mapLink, METHOD, PhotoStrip } from "@/components/order-parts";
import { AnswerButtons, DeliverForm, PickupForm, TripLocation } from "@/components/rider-parts";
import { Badge, buttonClass, ButtonLink, Note, PageHead, Pairs, Panel } from "@/components/ui";
import { tasks } from "@/db/schema";
import { fmtDay, fmtStamp, slotLabel } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { payState, TASK_LABEL } from "@/lib/status";
import { upiQr } from "@/lib/upi";
import { fullOrder } from "@/server/read";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { user, db, settings } = await page("delivery", `/rider/tasks/${id}`);
  const [t] = Number.isInteger(id) ? await db.select().from(tasks).where(eq(tasks.id, id)) : [];
  const f = t && t.staffId === user.id ? await fullOrder(db, t.orderId) : null;
  if (!f) notFound();
  const o = f.order, pickup = t.kind === "pickup";
  const { due } = payState(o);
  const open = ["assigned", "accepted", "on_way"].includes(t.status);
  // After the trip, the phone number and the address are no longer needed.
  const contact = t.status === "accepted" || t.status === "on_way";
  const qr = !pickup && t.status === "on_way" && due > 0 && settings.upiId ? await upiQr({ upiId: settings.upiId, name: settings.businessName, amount: due, note: o.number }) : null;
  const waiting = f.payments.some((p) => p.status === "submitted");
  return (
    <div className="mx-auto max-w-2xl">
      <PageHead back={{ href: open ? "/rider" : "/rider/history", label: open ? "today" : "history" }} title={pickup ? "Pickup" : "Delivery"}><Badge tone={t.status === "done" ? "green" : t.status === "rejected" ? "red" : t.status === "cancelled" ? "grey" : "neel"}>{TASK_LABEL[t.status]}</Badge>{o.express && <Badge tone="marigold">Express</Badge>}</PageHead>
      <div className="grid grid-cols-1 gap-5">
        <Panel title={contact ? f.customer.name : o.number}>
          {open && <><p className="text-lg">{o.address.line1}</p><p className="text-ink-2">{o.address.landmark && `${o.address.landmark}, `}{o.address.city} {o.address.pincode}</p></>}
          {contact && <div className="mt-4 flex flex-wrap gap-2"><a className={buttonClass("soft")} target="_blank" rel="noreferrer" href={mapLink(o.address)}>Navigate</a><a className={buttonClass("soft")} href={`tel:${f.customer.phone}`}>Call</a><a className={buttonClass("soft")} target="_blank" rel="noreferrer" href={`https://wa.me/91${f.customer.phone.replace(/\D/g, "").slice(-10)}`}>WhatsApp</a></div>}
          <div className={open ? "mt-4 border-t border-line pt-2" : ""}><Pairs rows={[["Order", o.number], [pickup ? "Pickup" : "Delivery", `${fmtDay(pickup ? o.pickupDate : o.deliveryDate)}, ${slotLabel(pickup ? o.pickupSlot : o.deliverySlot)}`], ["Pays by", METHOD[o.payMethod]], !!o.notes && open && ["Note", o.notes], t.status === "done" && ["Finished", fmtStamp(t.doneAt!)], t.status === "done" && ["You earned", rupees(t.earning)], t.cash > 0 && ["Cash you took", rupees(t.cash)], !!t.reason && ["Reason", t.reason]]} /></div>
        </Panel>
        {t.status === "assigned" && <Panel title="Can you take this trip?"><AnswerButtons id={t.id} kind={t.kind} /></Panel>}
        {t.status === "accepted" && <Panel title="Ready to go?"><p className="mb-4 text-ink-2">The customer gets a message when you start.</p><ActionButton action={startTripAction.bind(null, t.id)} success="Trip started. The customer is told.">Start trip</ActionButton></Panel>}
        {t.status === "on_way" && pickup && <Panel title="At the customer's door"><PickupForm taskId={t.id} items={f.items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, qty: i.qty }))} /></Panel>}
        {t.status === "on_way" && !pickup && (
          <Panel title="At the customer's door">
            {qr && !waiting && <details className="mb-4 rounded-xl border border-line px-4 py-1"><summary className="min-h-11 content-center font-medium">Show UPI code to the customer</summary><div className="pb-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element -- a code drawn for this order */}
              <img src={qr} alt={`UPI code to pay ${rupees(due)}`} width={220} height={220} className="mx-auto rounded-lg bg-white p-2" /><p className="mt-2 text-ink-2">The owner checks UPI payments. Ask the customer to type the reference number in their app.</p></div></details>}
            {waiting && <Note className="mb-4">The customer has sent a UPI payment. The owner is checking it, so type 0 for cash.</Note>}
            <DeliverForm taskId={t.id} due={due} upi={!!settings.upiId} />
          </Panel>
        )}
        {t.status === "on_way" && <TripLocation id={t.id} />}
        <Panel title="Clothes"><ul className="divide-y divide-line">{f.items.map((i) => <li key={i.id} className="flex justify-between gap-3 py-2"><span>{i.name}</span><span className="num font-medium">{qtyLabel(i.actualQty ?? i.qty, i.unit)}</span></li>)}</ul>{f.photos.some((p) => p.kind === "pickup") && <div className="mt-3"><PhotoStrip photos={f.photos} kinds={["pickup"]} /></div>}</Panel>
        {open && <ButtonLink look="ghost" href="/rider/help" className="justify-self-start">Problem with this trip?</ButtonLink>}
      </div>
    </div>
  );
}
