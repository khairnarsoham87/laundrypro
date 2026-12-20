import { notFound } from "next/navigation";
import { cancelOrderAction } from "@/actions/customer";
import { Tag } from "@/components/care";
import { ActionButton } from "@/components/forms";
import { AutoRefresh, PayOnline, ReviewForm, UpiForm } from "@/components/order-actions";
import { distanceKm, ItemsBill, mapLink, METHOD, PhotoStrip, StageLine, Timeline } from "@/components/order-parts";
import { ButtonLink, buttonClass, Note, PageHead, Pairs, Panel, PayBadge, Stars, StatusBadge } from "@/components/ui";
import { fmtDay, fmtStamp, slotLabel } from "@/lib/dates";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { CUSTOMER_CAN_CANCEL, payState, reached } from "@/lib/status";
import { upiLink, upiQr } from "@/lib/upi";
import { razorpayKey } from "@/server/payments";
import { fullOrder } from "@/server/read";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { user, db, settings } = await page("customer", `/app/orders/${id}`);
  const f = await fullOrder(db, id);
  if (!f || f.order.customerId !== user.id) notFound();
  const o = f.order;
  const { due, refund } = payState(o);
  const trip = f.trips.find((t) => t.task.status === "accepted" || t.task.status === "on_way");
  const waiting = f.payments.find((p) => p.status === "submitted");
  const delivered = reached(o.status, "delivered");
  const km = trip ? distanceKm(trip.task, o.address) : null;
  const deliveredBy = f.trips.find((t) => t.task.kind === "delivery" && t.task.status === "done")?.name ?? null;
  const canPay = due > 0 && o.weighed && !waiting;
  const pay = canPay && settings.upiId ? { upiId: settings.upiId, name: settings.businessName, amount: due, note: o.number } : null;

  return (
    <>
      {trip?.task.status === "on_way" && <AutoRefresh />}
      <PageHead back={{ href: "/app/orders", label: "my orders" }} title={o.number}>
        <StatusBadge status={o.status} customer />{o.status !== "cancelled" && <PayBadge order={o} />}
      </PageHead>

      {o.status === "cancelled"
        ? <Note tone="red" className="mb-5">This order was cancelled. {o.cancelReason}{refund > 0 && ` We will send back ${rupees(refund)}.`}</Note>
        : <Panel className="mb-5 py-6!"><StageLine status={o.status} /></Panel>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="order-2 grid min-w-0 gap-5 lg:order-1">
          <Panel title="Bill" action={o.status !== "cancelled" && <a className="inline-flex min-h-11 items-center text-neel-text hover:underline" href={`/api/invoice/${o.id}`}>{o.weighed ? "Download invoice" : "Download estimate"}</a>}>
            <ItemsBill order={o} items={f.items} />
            {refund > 0 && o.status !== "cancelled" && <Note tone="marigold" className="mt-3">You paid {rupees(refund)} more than the final bill. We will send it back.</Note>}
          </Panel>
          {f.photos.some((p) => p.kind !== "payment") && <Panel title="Photos"><PhotoStrip photos={f.photos} kinds={["pickup", "delivery"]} /></Panel>}
          <Panel title="What happened"><Timeline events={f.events} /></Panel>
        </div>

        <div className="order-1 grid gap-5 lg:order-2">
          {reached(o.status, "ready") && !delivered && (
            <Tag>
              <p className="text-center font-medium">Delivery code</p>
              <p className="num wide my-1 text-center text-5xl font-semibold tracking-[0.18em]!" aria-label={`Your code is ${o.otp.split("").join(" ")}`}>{o.otp}</p>
              <p className="narrow text-center text-ink-2">Tell it to the delivery person only after you have your clothes.</p>
            </Tag>
          )}
          {trip && (
            <Panel title={trip.task.kind === "pickup" ? "Coming for pickup" : "Bringing your clothes"}>
              <p className="text-lg font-medium">{trip.name}</p>
              {trip.vehicle && <p className="text-ink-2">{trip.vehicle}</p>}
              {trip.task.status === "on_way" && (
                <p className="mt-2" aria-live="polite">
                  {km !== null && trip.task.locatedAt ? <>About <strong className="num">{km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : `${km.toFixed(1)} km`}</strong> away <span className="text-ink-2">at {fmtStamp(trip.task.locatedAt)}</span></>
                    : trip.task.locatedAt ? <span className="text-ink-2">On the way. Location seen at {fmtStamp(trip.task.locatedAt)}.</span> : <span className="text-ink-2">On the way now.</span>}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <a className={buttonClass("soft")} href={`tel:${trip.phone}`}>Call</a>
                {trip.task.lat && trip.task.lng && <a className={buttonClass("soft")} target="_blank" rel="noreferrer" href={mapLink({ ...o.address, lat: trip.task.lat, lng: trip.task.lng }, false)}>See on map</a>}
              </div>
            </Panel>
          )}

          {waiting && <Panel title="Payment"><Note tone="marigold">We are checking your UPI payment of {rupees(waiting.amount)}. Reference {waiting.reference}.</Note></Panel>}
          {due > 0 && !o.weighed && <Note>You pay after pickup, when the weight and the bill are final.</Note>}
          {canPay && (
            <Panel title={`Pay ${rupees(due)}`}>
              {razorpayKey() && <div className="mb-5"><PayOnline orderId={o.id} due={due} name={settings.businessName} /></div>}
              {pay && (
                <>
                  <div className="mb-4 flex flex-col items-center gap-3 rounded-xl bg-sheet-2 p-4 text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element -- made on the server for this bill */}
                    <img src={await upiQr(pay)} alt={`UPI QR code to pay ${rupees(due)}`} width={196} height={196} className="rounded-lg bg-white p-2" />
                    <p className="text-[0.95rem] break-all">{settings.upiId}</p>
                    <a href={upiLink(pay)} className={buttonClass("primary", "w-full sm:hidden")}>Open my UPI app</a>
                  </div>
                  <UpiForm orderId={o.id} />
                </>
              )}
              {!delivered && <p className="mt-4 text-ink-2">{pay || razorpayKey() ? "Or pay in cash at delivery." : "Pay in cash at delivery."}</p>}
            </Panel>
          )}

          {o.status === "completed" && !f.review && <Panel title="How did we do?"><ReviewForm orderId={o.id} staffName={deliveredBy} /></Panel>}
          {f.review && (
            <Panel title="Your review">
              <Stars value={f.review.rating} />{f.review.comment && <p className="mt-1">{f.review.comment}</p>}
              {f.review.reply && <div className="mt-3 border-l-2 border-dashed border-stitch pl-4"><p className="font-medium">{settings.businessName}</p><p className="text-ink-2">{f.review.reply}</p></div>}
            </Panel>
          )}

          <Panel title="Details">
            <Pairs rows={[
              ["Pickup", <>{fmtDay(o.pickupDate)}<br />{slotLabel(o.pickupSlot)}</>], ["Delivery", <>{fmtDay(o.deliveryDate)}<br />{slotLabel(o.deliverySlot)}</>],
              ["Address", `${o.address.line1}, ${o.address.city} ${o.address.pincode}`], ["Payment", METHOD[o.payMethod]], o.express && ["Speed", "Express"], !!o.notes && ["Your note", o.notes], o.pointsEarned > 0 && ["Points earned", String(o.pointsEarned)],
            ]} />
          </Panel>
          <div className="flex flex-wrap gap-2">
            {(o.status === "completed" || o.status === "cancelled") && <ButtonLink href={`/app/book?again=${o.id}`}>Order again</ButtonLink>}
            <ButtonLink look="line" href={`/app/help?order=${o.number}`}>Get help</ButtonLink>
            {CUSTOMER_CAN_CANCEL.includes(o.status) && (
              <ActionButton look="danger" action={cancelOrderAction.bind(null, o.id)} success="Order cancelled" ask={{ label: "Why are you cancelling?", options: ["Plans changed", "Booked by mistake", "Wrong time"] }}
                confirm={{ title: "Cancel this order?", body: "The pickup will not happen. Used points come back to you.", yes: "Cancel order", danger: true }}>Cancel order</ActionButton>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
