"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { placeOrderAction, quoteAction } from "@/actions/customer";
import type { PayMethod } from "@/db/schema";
import { deliveryDays, earliestDelivery, openSlots, pickupDays } from "@/lib/booking";
import { fmtDay, slotLabel } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import type { Bill } from "@/lib/pricing";
import type { Catalog } from "@/server/catalog";
import { AddressForm, type AddressRow } from "./address";
import { Care } from "./care";
import { Stepper } from "./estimator";
import { Spinner, Switch, useAct } from "./forms";
import { Button, inputClass, Note, Pairs } from "./ui";

type Props = {
  catalog: Catalog; addresses: AddressRow[]; points: number; pointValue: number; expressPercent: number; week: { slots: string[]; closedDays: number[] };
  upi: boolean; online: boolean; start: { items: Record<number, number>; express: boolean; coupon: string }; offers: { code: string; title: string }[];
};
const STEPS = ["Clothes", "Pickup and delivery", "Review and book"];

export function BillRows({ bill, express, taxRate }: { bill: Bill; express: boolean; taxRate?: number }) {
  return (
    <Pairs rows={[
      ["Clothes", rupees(bill.itemsTotal)], express && ["Express", rupees(bill.expressFee)], ["Pickup and delivery", bill.deliveryFee ? rupees(bill.deliveryFee) : "Free"],
      bill.memberDiscount > 0 && ["Membership discount", `−${rupees(bill.memberDiscount)}`], bill.couponDiscount > 0 && ["Coupon", `−${rupees(bill.couponDiscount)}`], bill.pointsDiscount > 0 && [`${bill.pointsUsed} points`, `−${rupees(bill.pointsDiscount)}`],
      bill.tax > 0 && [`GST${taxRate ? ` ${taxRate}%` : ""}`, rupees(bill.tax)], bill.roundOff !== 0 && ["Round off", `${bill.roundOff < 0 ? "−" : ""}${rupees(Math.abs(bill.roundOff))}`],
      [<span key="t" className="text-lg font-semibold text-ink">Total</span>, <span key="v" className="text-xl font-semibold">{rupees(bill.total)}</span>],
    ]} />
  );
}

function Choice({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onClick} className="min-h-11 rounded-xl border border-line-strong bg-sheet px-3 py-2 text-left transition-colors hover:bg-steam disabled:opacity-40 aria-checked:border-neel aria-checked:bg-neel aria-checked:text-on-neel">{children}</button>;
}
const Group = ({ label, children }: { label: string; children: ReactNode }) => <div><p className="mb-2 font-medium">{label}</p><div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">{children}</div></div>;

export function Booking(p: Props) {
  const all = p.catalog.flatMap((c) => c.services);
  const [step, setStep] = useState(0);
  const [qty, setQty] = useState(p.start.items);
  const [express, setExpress] = useState(p.start.express);
  const [addressId, setAddressId] = useState(p.addresses[0]?.id ?? 0);
  const [adding, setAdding] = useState(p.addresses.length === 0);
  const days = pickupDays(p.week);
  const [pickup, setPickup] = useState(days[0]);
  const [pickupSlot, setPickupSlot] = useState(openSlots(p.week, days[0])[0]);
  const chosen = all.filter((s) => qty[s.id]);
  const first = earliestDelivery(pickup, chosen.map((s) => s.hours), express, p.week);
  const [wantedDay, setWantedDay] = useState("");
  const delivery = wantedDay >= first ? wantedDay : first;
  const [deliverySlot, setDeliverySlot] = useState(p.week.slots[0]);
  const [notes, setNotes] = useState("");
  const [pay, setPay] = useState<PayMethod>(p.upi ? "upi" : "cash");
  const [code, setCode] = useState(p.start.coupon);
  const [typed, setTyped] = useState(p.start.coupon);
  const [usePoints, setUsePoints] = useState(false);
  const [quote, setQuote] = useState<{ bill: Bill; couponError: string | null; couponTitle: string | null } | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const { act, busy, error } = useAct();
  const router = useRouter();
  const key = useRef("");
  const top = useRef<HTMLDivElement>(null);

  const cart = JSON.stringify(chosen.map((s) => ({ serviceId: s.id, qty: qty[s.id] })));
  const points = usePoints ? p.points : 0;
  useEffect(() => {
    let stale = false;
    const t = setTimeout(async () => {
      if (cart === "[]") { setQuote(null); return; }
      try {
        const r = await quoteAction({ items: JSON.parse(cart), express, couponCode: code, points });
        if (stale) return;
        if (r.ok) { setQuote(r.data); setQuoteError(null); } else setQuoteError(r.error);
      } catch { if (!stale) setQuoteError("No connection to the server. Check your internet."); }
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [cart, express, code, points]);

  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ block: "start" }); };
  const address = p.addresses.find((a) => a.id === addressId);
  const book = () => {
    // One key for this booking, so a double tap or a retry on a bad connection cannot order twice.
    key.current ||= crypto.randomUUID();
    act(() => placeOrderAction({
      requestKey: key.current, items: JSON.parse(cart), express, addressId, pickupDate: pickup, pickupSlot, deliveryDate: delivery, deliverySlot, notes, payMethod: pay,
      couponCode: quote?.couponError ? "" : code, points: quote?.bill.pointsUsed ?? 0,
    }), { success: "Your order is placed", quiet: true, done: (d) => router.push(`/app/orders/${d.id}`) });
  };

  return (
    <div ref={top} className="grid scroll-mt-24 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <ol className="mb-6 grid grid-cols-3 gap-2">
          {STEPS.map((s, i) => (
            <li key={s}><button type="button" disabled={i >= step} onClick={() => go(i)} aria-current={i === step ? "step" : undefined} className="w-full cursor-default border-t-4 border-line pt-2 text-left text-ink-2 transition-colors enabled:cursor-pointer enabled:border-neel aria-[current=step]:border-stitch aria-[current=step]:font-semibold aria-[current=step]:text-ink"><span className="narrow">{s}</span></button></li>
          ))}
        </ol>

        {step === 0 && (
          <div className="page-in space-y-7">
            {p.catalog.map((c) => (
              <section key={c.id} aria-labelledby={`c${c.id}`}>
                <h2 id={`c${c.id}`} className="mb-1 flex items-center gap-2 text-xl"><Care name={c.icon} className="size-6 text-neel-text" />{c.name}</h2>
                <ul className="divide-y divide-line">
                  {c.services.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                      <div className="min-w-0 flex-1 basis-40"><p className="font-medium">{s.name}</p><p className="num text-ink-2">{rupees(s.price)} per {s.unit}{s.unit === "kg" && s.minQty > 1000 ? `, from ${qtyLabel(s.minQty, "kg")}` : ""}</p></div>
                      <Stepper label={s.name} value={qty[s.id] ?? 0} unit={s.unit} min={s.minQty} onChange={(n) => setQty((q) => ({ ...q, [s.id]: n }))} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <label className="sheet flex cursor-pointer items-center justify-between gap-4 p-4"><span><span className="font-medium">Express</span><span className="block text-ink-2">About half the time, for {p.expressPercent}% extra</span></span><Switch checked={express} onChange={setExpress} /></label>
          </div>
        )}

        {step === 1 && (
          <div className="page-in space-y-7">
            <section>
              <h2 className="mb-3 text-xl">Where</h2>
              {p.addresses.length > 0 && (
                <div role="radiogroup" aria-label="Pickup address" className="mb-3 grid gap-2 sm:grid-cols-2">
                  {p.addresses.map((a) => <Choice key={a.id} on={a.id === addressId} onClick={() => setAddressId(a.id)}><span className="font-semibold">{a.label}</span><span className="block">{a.line1}, {a.city} {a.pincode}</span></Choice>)}
                </div>
              )}
              {adding ? <div className="sheet p-4"><AddressForm done={(id) => { setAddressId(id); setAdding(false); }} /></div> : <Button look="ghost" onClick={() => setAdding(true)}>Add another address</Button>}
            </section>
            <section className="space-y-4">
              <h2 className="text-xl">Pickup</h2>
              <Group label="Day">{days.map((d) => <Choice key={d} on={d === pickup} onClick={() => { setPickup(d); const open = openSlots(p.week, d); if (!open.includes(pickupSlot)) setPickupSlot(open[0]); }}>{fmtDay(d)}</Choice>)}</Group>
              <Group label="Time">{openSlots(p.week, pickup).map((x) => <Choice key={x} on={x === pickupSlot} onClick={() => setPickupSlot(x)}>{slotLabel(x)}</Choice>)}</Group>
            </section>
            <section className="space-y-4">
              <h2 className="text-xl">Delivery</h2>
              <Group label="Day">{deliveryDays(first, p.week, 6).map((d) => <Choice key={d} on={d === delivery} onClick={() => setWantedDay(d)}>{fmtDay(d)}</Choice>)}</Group>
              <Group label="Time">{p.week.slots.map((x) => <Choice key={x} on={x === deliverySlot} onClick={() => setDeliverySlot(x)}>{slotLabel(x)}</Choice>)}</Group>
            </section>
            <div><label htmlFor="notes" className="mb-1 block font-medium">Note for us <span className="font-normal text-ink-2">(optional)</span></label><textarea id="notes" rows={2} maxLength={500} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stains, fabric care, or how to reach your door" /></div>
          </div>
        )}

        {step === 2 && (
          <div className="page-in space-y-7">
            <section>
              <h2 className="mb-2 text-xl">Your order</h2>
              <Pairs rows={[...chosen.map((s): [ReactNode, ReactNode] => [s.name, qtyLabel(qty[s.id], s.unit)]), ["Pickup", `${fmtDay(pickup)}, ${slotLabel(pickupSlot)}`], ["Delivery", `${fmtDay(delivery)}, ${slotLabel(deliverySlot)}`], ["Address", address ? `${address.line1}, ${address.pincode}` : "Not chosen"]]} />
            </section>
            <section>
              <h2 className="mb-2 text-xl">Coupon and points</h2>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setCode(typed.trim().toUpperCase()); }}>
                <label htmlFor="coupon" className="sr-only">Coupon code</label>
                <input id="coupon" className={`${inputClass} uppercase placeholder:normal-case`} placeholder="Coupon code" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={20} />
                {code && code === typed.trim().toUpperCase() ? <Button look="soft" onClick={() => { setCode(""); setTyped(""); }}>Remove</Button> : <Button look="soft" type="submit" disabled={!typed.trim()}>Apply</Button>}
              </form>
              <div aria-live="polite">{code && quote && (quote.couponError ? <p className="mt-2 font-medium text-red">{quote.couponError}</p> : quote.couponTitle && <p className="mt-2 font-medium text-green">{quote.couponTitle}</p>)}</div>
              {!code && p.offers.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{p.offers.map((o) => <button key={o.code} type="button" onClick={() => { setTyped(o.code); setCode(o.code); }} className="min-h-11 rounded-xl border-2 border-dashed border-stitch px-3 text-left hover:bg-stitch-soft"><span className="font-semibold">{o.code}</span> <span className="text-ink-2">{o.title}</span></button>)}</div>}
              {p.points > 0 && p.pointValue > 0 && <label className="mt-4 flex cursor-pointer items-center justify-between gap-4"><span>Use my {p.points} points <span className="text-ink-2">(worth {rupees(p.points * p.pointValue)})</span></span><Switch checked={usePoints} onChange={setUsePoints} /></label>}
            </section>
            <section>
              <h2 className="mb-2 text-xl">How will you pay?</h2>
              <div role="radiogroup" aria-label="Payment" className="grid gap-2 sm:grid-cols-3">
                {p.upi && <Choice on={pay === "upi"} onClick={() => setPay("upi")}><span className="font-semibold">UPI</span><span className="block">Scan after pickup</span></Choice>}
                {p.online && <Choice on={pay === "online"} onClick={() => setPay("online")}><span className="font-semibold">Card or online</span><span className="block">Pay after pickup</span></Choice>}
                <Choice on={pay === "cash"} onClick={() => setPay("cash")}><span className="font-semibold">Cash</span><span className="block">Pay at delivery</span></Choice>
              </div>
            </section>
          </div>
        )}
      </div>

      <aside className="sheet sticky bottom-20 z-10 p-4 lg:top-24 lg:bottom-auto lg:p-5" aria-label="Price">
        <div className="hidden lg:block">
          <h2 className="mb-2 text-xl">Price</h2>
          {quote && chosen.length ? <BillRows bill={quote.bill} express={express} /> : <p className="text-ink-2">Add clothes to see the price.</p>}
        </div>
        {step === 2 && quote && <div className="mb-3 lg:hidden"><BillRows bill={quote.bill} express={express} /></div>}
        <div className="flex items-center justify-between gap-4 lg:mt-4 lg:block">
          <p className="num lg:hidden"><span className="block text-ink-2">{step === 2 ? "To pay" : "Total so far"}</span><span className="text-2xl font-semibold">{rupees(chosen.length ? (quote?.bill.total ?? 0) : 0)}</span></p>
          <div className="flex gap-2 lg:w-full">
            {step > 0 && <Button look="soft" onClick={() => go(step - 1)} disabled={busy}>Back</Button>}
            {step < 2 ? <Button className="grow" disabled={step === 0 ? !chosen.length : !addressId} onClick={() => go(step + 1)}>Continue</Button> : <Button className="grow" onClick={book} disabled={busy || !quote || !chosen.length || !addressId}>{busy && <Spinner />}Place order</Button>}
          </div>
        </div>
        {(error || quoteError) && <p role="alert" className="mt-3 font-medium text-red">{error ?? quoteError}</p>}
        {chosen.some((s) => s.unit === "kg") && step === 2 && <Note className="mt-3 text-[0.95rem]">This is an estimate. We weigh the clothes at your door, and that weight sets the final bill.</Note>}
      </aside>
    </div>
  );
}
