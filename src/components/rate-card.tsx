import Link from "next/link";
import { qtyLabel, rupees } from "@/lib/money";
import type { Catalog } from "@/server/catalog";
import { Care } from "./care";

/** Prices the way a laundry prints them: a list you can read down, not a wall of cards. */
export function RateCard({ catalog, limit }: { catalog: Catalog; limit?: number }) {
  return (
    <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
      {catalog.map((c) => (
        <section key={c.id} aria-labelledby={`cat-${c.id}`}>
          <h3 id={`cat-${c.id}`} className="mb-2 flex items-center gap-3 text-xl"><span className="grid size-11 place-items-center rounded-xl bg-neel text-on-neel"><Care name={c.icon} /></span>{c.name}</h3>
          <ul className="divide-y divide-line">
            {c.services.slice(0, limit).map((s) => (
              <li key={s.id}>
                <Link href={`/services/${s.id}`} className="group flex items-baseline gap-3 rounded-lg px-1 py-3 hover:bg-steam">
                  <span className="min-w-0 group-hover:text-neel-text"><span className="font-medium">{s.name}</span>{!limit && <span className="block text-ink-2">{s.description}{s.unit === "kg" && s.minQty > 1 ? ` Smallest load ${qtyLabel(s.minQty, "kg")}.` : ""}</span>}</span>
                  <span aria-hidden="true" className="min-w-4 grow border-b border-dotted border-line-strong" />
                  <span className="num shrink-0"><span className="font-semibold">{rupees(s.price)}</span> <span className="narrow text-ink-2">per {s.unit}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
