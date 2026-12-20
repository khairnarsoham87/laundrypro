import Link from "next/link";
import type { orders, OrderStatus } from "@/db/schema";
import { fmtDay, fmtStamp, slotLabel } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import { reached, STAGES } from "@/lib/status";
import type { FullOrder } from "@/server/read";
import { Care } from "./care";
import { Pairs, PayBadge, StatusBadge } from "./ui";

type Order = typeof orders.$inferSelect;

/** The trip of the clothes, drawn as stitches between care symbols. */
export function StageLine({ status }: { status: OrderStatus }) {
  const at = STAGES.findLastIndex((s) => reached(status, s.from));
  return (
    <ol className="flex" aria-label="Progress">
      {STAGES.map((s, i) => {
        const done = i <= at;
        const now = i === at && status !== "completed";
        return (
          <li key={s.key} className="relative flex min-w-0 flex-1 flex-col items-center text-center" aria-current={now ? "step" : undefined}>
            {i > 0 && <span aria-hidden="true" className={`absolute top-5.5 right-1/2 w-full border-t-[3px] border-dashed ${done ? "border-stitch" : "border-line"}`} />}
            <span className={`relative z-[1] grid size-11 place-items-center rounded-full ${now ? "bg-neel text-on-neel ring-4 ring-steam" : done ? "bg-ink text-linen" : "border-2 border-line bg-sheet text-ink-2"}`}><Care name={s.icon} className="size-5.5" moving={now && s.icon === "tub"} /></span>
            <span className={`narrow mt-2 px-0.5 text-[0.95rem] leading-tight ${now ? "font-semibold" : done ? "" : "text-ink-2"}`}>{s.label}<span className="sr-only">{done ? ", done" : ", not yet"}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

export function Timeline({ events }: { events: FullOrder["events"] }) {
  return (
    <ol className="space-y-4">
      {[...events].reverse().map((e, i) => (
        <li key={e.id} className="relative flex gap-3 pl-1">
          <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${i === 0 ? "bg-stitch" : "bg-line-strong"}`} />
          <div className="min-w-0"><p className={i === 0 ? "font-medium" : ""}>{e.note}</p><p className="num text-[0.95rem] text-ink-2">{fmtStamp(e.at)}</p></div>
        </li>
      ))}
    </ol>
  );
}

export function ItemsBill({ order: o, items }: { order: Order; items: FullOrder["items"] }) {
  const roundOff = o.total - (o.itemsTotal + o.expressFee + o.deliveryFee - o.memberDiscount - o.couponDiscount - o.pointsDiscount + o.tax);
  return (
    <Pairs rows={[
      ...items.map((i): [React.ReactNode, React.ReactNode] => [
        <span key="n"><span className="text-ink">{i.name}</span><span className="num block text-[0.95rem]">{i.actualQty === 0 ? "Not given" : `${qtyLabel(i.actualQty ?? i.qty, i.unit)} at ${rupees(i.price)}`}{i.actualQty !== null && i.actualQty !== i.qty && i.actualQty !== 0 ? `, booked ${qtyLabel(i.qty, i.unit)}` : ""}{i.actualQty !== 0 && (i.actualQty ?? i.qty) < i.minQty ? `, charged as ${qtyLabel(i.minQty, i.unit)}` : ""}</span></span>,
        rupees(i.amount)]),
      o.expressFee > 0 && ["Express", rupees(o.expressFee)], ["Pickup and delivery", o.deliveryFee ? rupees(o.deliveryFee) : "Free"], o.memberDiscount > 0 && ["Membership discount", `−${rupees(o.memberDiscount)}`],
      o.couponDiscount > 0 && [`Coupon ${o.couponCode}`, `−${rupees(o.couponDiscount)}`], o.pointsDiscount > 0 && [`${o.pointsUsed} points`, `−${rupees(o.pointsDiscount)}`], o.tax > 0 && [`GST ${o.rates.taxRate}%`, rupees(o.tax)],
      roundOff !== 0 && ["Round off", `${roundOff < 0 ? "−" : ""}${rupees(Math.abs(roundOff))}`], [<span key="t" className="text-lg font-semibold text-ink">{o.weighed ? "Final bill" : "Estimated bill"}</span>, <span key="v" className="text-xl font-semibold">{rupees(o.total)}</span>],
      o.paid > 0 && ["Paid", rupees(o.paid)],
    ]} />
  );
}

export const METHOD: Record<string, string> = { cash: "Cash", upi: "UPI", online: "Card or online" };

export function PhotoStrip({ photos, kinds }: { photos: FullOrder["photos"]; kinds?: string[] }) {
  const list = photos.filter((p) => !kinds || kinds.includes(p.kind));
  if (!list.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {list.map((p, i) => (
        <li key={p.id}><a href={`/api/photos/${p.id}`} target="_blank" rel="noreferrer" className="block rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element -- private photo, checked on every request */}
          <img src={`/api/photos/${p.id}`} alt={`${{ pickup: "Clothes at pickup", delivery: "Clothes at delivery", payment: "Payment screenshot" }[p.kind]}, photo ${i + 1}`} loading="lazy" className="size-24 rounded-xl border border-line object-cover" /></a></li>
      ))}
    </ul>
  );
}

/** One order in a list, for the customer. */
export const OrderRow = ({ order: o, href }: { order: Order; href: string }) => (
  <li>
    <Link href={href} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl px-2 py-4 hover:bg-steam">
      <div className="min-w-0"><p className="num font-semibold">{o.number}</p><p className="text-ink-2">{o.status === "completed" || o.status === "cancelled" ? `Booked for ${fmtDay(o.pickupDate)}` : o.weighed ? `Delivery ${fmtDay(o.deliveryDate)}, ${slotLabel(o.deliverySlot)}` : `Pickup ${fmtDay(o.pickupDate)}, ${slotLabel(o.pickupSlot)}`}</p></div>
      <div className="flex w-full items-center gap-2 sm:w-auto"><StatusBadge status={o.status} customer />{o.status !== "cancelled" && <PayBadge order={o} />}<span className="num ml-auto min-w-20 text-right font-semibold">{rupees(o.total)}</span></div>
    </Link>
  </li>
);

export function mapLink(a: { lat: string | null; lng: string | null; line1: string; landmark: string; city: string; pincode: string }, directions = true) {
  const to = a.lat && a.lng ? `${a.lat},${a.lng}` : `${a.line1}, ${a.landmark ? `${a.landmark}, ` : ""}${a.city} ${a.pincode}`;
  return directions ? `https://www.google.com/maps/dir/?api=1&travelmode=two-wheeler&destination=${encodeURIComponent(to)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(to)}`;
}
export function distanceKm(a: { lat: string | null; lng: string | null }, b: { lat: string | null; lng: string | null }) {
  if (!a.lat || !a.lng || !b.lat || !b.lng) return null;
  const r = (v: string) => (Number(v) * Math.PI) / 180;
  const h = Math.sin((r(b.lat) - r(a.lat)) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin((r(b.lng) - r(a.lng)) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}
