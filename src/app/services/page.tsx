import type { Metadata } from "next";
import { RateCard } from "@/components/rate-card";
import { Site } from "@/components/site";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { getDb } from "@/db";
import { getCatalog } from "@/server/catalog";

export const metadata: Metadata = { title: "Services and prices" };
export default async function Services() {
  const catalog = await getCatalog(await getDb());
  return (
    <Site>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <PageHead title="Services and prices"><ButtonLink href="/app/book">Book a pickup</ButtonLink></PageHead>
        {catalog.length ? <RateCard catalog={catalog} /> : <Empty icon="tub" title="Prices are coming soon"><p>The owner has not added services yet.</p></Empty>}
      </div>
    </Site>
  );
}
