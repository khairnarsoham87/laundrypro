import { notFound } from "next/navigation";
import { Thread } from "@/components/support";
import { PageHead } from "@/components/ui";
import { page } from "@/lib/session";
import { ticketThread } from "@/server/read";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const { user, db } = await page("delivery", `/rider/help/${id}`);
  const t = await ticketThread(db, id);
  if (!t || t.ticket.userId !== user.id) notFound();
  return <div className="mx-auto max-w-3xl"><PageHead back={{ href: "/rider/help", label: "help" }} title={t.ticket.subject} /><Thread t={t} mine="person" /></div>;
}
