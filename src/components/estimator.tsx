"use client";

import { useState } from "react";
import type { Rates } from "@/db/schema";
import { earliestDelivery } from "@/lib/booking";
import { fmtDay } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import { priceOrder } from "@/lib/pricing";
import { Care, Tag } from "./care";
import { Switch } from "./forms";
import { ButtonLink } from "./ui";

type S = { id: number; name: string; unit: "kg" | "piece"; price: number; minQty: number; hours: number; icon: string };

export function Stepper({ value, onChange, unit, min = 1, label }: { value: number; onChange: (n: number) => void; unit: "kg" | "piece"; min?: number; label: string }) {
  const step = unit === "kg" ? 500 : 1;
  const start = Math.max(min, unit === "kg" ? 1000 : 1);
  const btn = "grid size-11 place-items-center rounded-xl bg-steam text-xl leading-none text-neel-text transition-transform hover:bg-sheet-2 active:scale-90 disabled:opacity-40";
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={`Less ${label}`} disabled={value === 0} onClick={() => onChange(value - step < start ? 0 : value - step)}>−</button>
      <output className="num narrow min-w-16 text-center font-semibold" aria-live="polite">{value ? qtyLabel(value, unit).replace(/ pieces?/, "") : "0"}</output>
      <button type="button" className={btn} aria-label={`More ${label}`} disabled={value >= (unit === "kg" ? 100_000 : 500)} onClick={() => onChange(value === 0 ? start : value + step)}>+</button>
    </div>
  );
}

/** The price calculator on the home page. It is the laundry tag itself, filled in by the visitor. */
export function Estimator({ services, rates, pickup, week }: { services: S[]; rates: Rates; pickup: string; week: { slots: string[]; closedDays: number[] } }) {
  const [qty, setQty] = useState<Record<number, number>>(() => (services[0] ? { [services[0].id]: services[0].unit === "kg" ? 4000 : 4 } : {}));
  const [fast, setFast] = useState(false);
  const lines = services.filter((s) => qty[s.id]);
  const bill = priceOrder({ lines: lines.map((s) => ({ ...s, qty: qty[s.id] })), express: fast, rates });
  const query = lines.map((s) => `${s.id}:${qty[s.id]}`).join(",");
  return (
    <Tag className="hang w-full max-w-md">
      <h2 className="text-center text-xl">What will it cost?</h2>
      <ul className="mt-3 divide-y divide-line">
        {services.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-2">
            <Care name={s.icon} className="size-6 text-neel-text" />
            <span className="narrow min-w-0 grow leading-tight"><span className="block font-medium">{s.name}</span><span className="num text-ink-2">{rupees(s.price)} per {s.unit}</span></span>
            <Stepper value={qty[s.id] ?? 0} unit={s.unit} min={s.minQty} label={s.name} onChange={(n) => setQty((q) => ({ ...q, [s.id]: n }))} />
          </li>
        ))}
      </ul>
      <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-t border-line">
        <span className="narrow font-medium">Express, {rates.expressPercent}% extra</span><Switch checked={fast} onChange={setFast} />
      </label>
      <div className="mt-2 flex items-end justify-between gap-4 border-t-2 border-dashed border-stitch pt-4">
        <p className="narrow leading-tight text-ink-2">{lines.length ? <>Back with you<br /><span className="text-lg font-semibold text-ink">{fmtDay(earliestDelivery(pickup, lines.map((l) => l.hours), fast, week))}</span></> : "Add clothes to see the price"}</p>
        <p className="num wide text-4xl font-semibold" aria-live="polite">{rupees(lines.length ? bill.total : 0)}</p>
      </div>
      <p className="narrow mt-1 min-h-6 text-right text-[0.95rem] text-ink-2">{!lines.length ? "" : `${bill.deliveryFee ? `Includes ${rupees(bill.deliveryFee)} pickup and delivery` : "Free pickup and delivery"}${bill.tax ? `, with ${rates.taxRate}% GST` : ""}`}</p>
      <ButtonLink href={`/app/book${query ? `?items=${query}${fast ? "&express=1" : ""}` : ""}`} className="mt-3 w-full">Book this pickup</ButtonLink>
    </Tag>
  );
}
