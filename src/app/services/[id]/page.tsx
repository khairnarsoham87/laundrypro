import { notFound } from "next/navigation";
import { Care } from "@/components/care";
import { Site } from "@/components/site";
import { ButtonLink, PageHead, Pairs, Panel } from "@/components/ui";
import { getDb } from "@/db";
import { earliestDelivery, pickupDays } from "@/lib/booking";
import { fmtDay } from "@/lib/dates";
import { qtyLabel, rupees } from "@/lib/money";
import { loadSettings } from "@/lib/session";
import { getCatalog } from "@/server/catalog";

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const [catalog, s] = await Promise.all([getCatalog(await getDb()), loadSettings()]);
  const cat = catalog.find((c) => c.services.some((x) => x.id === id));
  const service = cat?.services.find((x) => x.id === id);
  if (!cat || !service) notFound();
  const pickup = pickupDays(s, 1)[0];
  const first = service.unit === "kg" ? Math.max(service.minQty, 3000) : Math.max(service.minQty, 1);
  return (
    <Site>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <PageHead back={{ href: "/services", label: "services" }} title={<span className="flex items-center gap-3"><Care name={cat.icon} className="size-9 text-neel-text" />{service.name}</span>} />
        <p className="mb-6 max-w-xl text-lg text-ink-2">{service.description}</p>
        <Panel>
          <Pairs rows={[
            ["Price", `${rupees(service.price)} per ${service.unit}`], service.minQty > 1 && ["Smallest order", qtyLabel(service.minQty, service.unit)],
            ["Usual time", `${Math.ceil(service.hours / 24)} ${service.hours <= 24 ? "day" : "days"}`], ["Express", `${s.expressPercent}% extra, about half the time`],
            !!pickup && ["If picked up on the next free day", `Back by ${fmtDay(earliestDelivery(pickup, [service.hours], false, s))}`],
          ]} />
          <ButtonLink href={`/app/book?items=${service.id}:${first}`} className="mt-5 w-full sm:w-auto">Book this service</ButtonLink>
        </Panel>
      </div>
    </Site>
  );
}
