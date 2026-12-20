import { ContactButtons, NewTicket, TicketList } from "@/components/support";
import { PageHead, Panel } from "@/components/ui";
import { rupees } from "@/lib/money";
import { page } from "@/lib/session";
import { myTickets } from "@/server/read";

export default async function Help({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  const { user, db, settings: s } = await page("customer", "/app/help");
  const list = await myTickets(db, user.id);
  const faq: [string, string][] = [
    ["Why did my bill change after pickup?", "The price at booking is an estimate. The delivery person weighs the clothes at your door, and that weight sets the final bill."],
    ["When do I share the delivery code?", "Only after you have your clothes in hand. The code proves that the delivery reached you."],
    ["How do I pay?", s.upiId ? "Scan the UPI code on the order page after pickup, then type the reference number. Or pay in cash at delivery." : "Pay in cash at delivery."],
    ["Can I cancel?", "Yes, until the clothes are picked up. Open the order and choose Cancel order. After pickup, send us a message."],
    ["What does pickup and delivery cost?", `${s.deliveryFee ? rupees(s.deliveryFee) : "Nothing"}${s.deliveryFee && s.freeDeliveryAbove ? `, and free when the order is ${rupees(s.freeDeliveryAbove)} or more` : ""}.`],
  ];
  return (
    <>
      <PageHead title="Help"><ContactButtons s={s} /></PageHead>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Common questions">
          <div className="divide-y divide-line">{faq.map(([q, a]) => <details key={q} className="group py-1"><summary className="flex min-h-11 items-center justify-between gap-3 font-medium marker:content-none">{q}<span aria-hidden="true" className="text-xl text-ink-2 transition-transform group-open:rotate-45">+</span></summary><p className="pb-3 text-ink-2">{a}</p></details>)}</div>
        </Panel>
        <div className="grid grid-cols-1 gap-5">
          <Panel title="Send us a message"><NewTicket subject={order ? `Order ${order.slice(0, 20)}` : ""} /></Panel>
          <Panel title="Your messages"><TicketList tickets={list} base="/app/help" /></Panel>
        </div>
      </div>
    </>
  );
}
