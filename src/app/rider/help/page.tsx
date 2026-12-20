import { ContactButtons, NewTicket, TicketList } from "@/components/support";
import { PageHead, Panel } from "@/components/ui";
import { page } from "@/lib/session";
import { myTickets } from "@/server/read";

export default async function Help() {
  const { user, db, settings } = await page("delivery", "/rider/help");
  const list = await myTickets(db, user.id);
  return (
    <>
      <PageHead title="Help"><ContactButtons s={settings} /></PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Message the owner"><NewTicket /></Panel>
        <Panel title="Your messages"><TicketList tickets={list} base="/rider/help" /></Panel>
      </div>
    </>
  );
}
