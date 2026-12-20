import { notFound } from "next/navigation";
import { closeTicketAction } from "@/actions/owner";
import { ActionButton } from "@/components/forms";
import { Thread, TICKET } from "@/components/support";
import { Badge, buttonClass, PageHead } from "@/components/ui";
import { page } from "@/lib/session";
import { ticketThread } from "@/server/read";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { db } = await page("owner", `/owner/support/${id}`);
  const t = await ticketThread(db, id);
  if (!t) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead back={{ href: "/owner/support", label: "support" }} title={t.ticket.subject}>
        <Badge tone={TICKET[t.ticket.status].tone}>{t.ticket.status === "open" ? "Needs a reply" : TICKET[t.ticket.status].label}</Badge><a className={buttonClass("soft")} href={`tel:${t.phone}`}>Call {t.name.split(" ")[0]}</a>
        {t.ticket.status !== "closed" && <ActionButton look="line" action={closeTicketAction.bind(null, id)} success="Closed">Close</ActionButton>}
      </PageHead>
      <Thread t={t} mine="owner" />
    </div>
  );
}
