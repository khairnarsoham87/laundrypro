import Link from "next/link";
import { openTicketAction, replyTicketAction } from "@/actions/customer";
import { fmtStamp } from "@/lib/dates";
import type { Settings } from "@/lib/settings";
import type { myTickets, ticketThread } from "@/server/read";
import { SpecForm } from "./forms";
import { Badge, buttonClass, Empty, Panel } from "./ui";

export const TICKET = { open: { label: "Waiting for a reply", tone: "marigold" }, answered: { label: "Answered", tone: "green" }, closed: { label: "Closed", tone: "grey" } } as const;

export function ContactButtons({ s }: { s: Settings }) {
  const digits = s.phone.replace(/\D/g, "");
  if (!digits && !s.email) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {digits && <><a className={buttonClass("soft")} href={`tel:${s.phone.replace(/\s/g, "")}`}>Call</a><a className={buttonClass("soft")} target="_blank" rel="noreferrer" href={`https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`}>WhatsApp</a></>}
      {s.email && <a className={buttonClass("soft")} href={`mailto:${s.email}`}>Email</a>}
    </div>
  );
}

export function TicketList({ tickets, base }: { tickets: Awaited<ReturnType<typeof myTickets>>; base: string }) {
  if (!tickets.length) return <Empty icon="tag" title="No messages yet"><p>Your questions and our replies stay here.</p></Empty>;
  return (
    <ul className="divide-y divide-line">
      {tickets.map((t) => (
        <li key={t.id}><Link href={`${base}/${t.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-3 hover:bg-steam"><span><span className="block font-medium">{t.subject}</span><span className="num text-[0.95rem] text-ink-2">{fmtStamp(t.updatedAt)}</span></span><Badge tone={TICKET[t.status].tone}>{TICKET[t.status].label}</Badge></Link></li>
      ))}
    </ul>
  );
}
export const NewTicket = ({ subject }: { subject?: string }) => (
  <SpecForm action={openTicketAction} submit="Send message" success="Message sent" key={subject} values={{ subject }} fields={[{ name: "subject", label: "What is it about?" }, { name: "body", label: "Message", type: "textarea" }]} />
);

export function Thread({ t, mine }: { t: NonNullable<Awaited<ReturnType<typeof ticketThread>>>; mine: "owner" | "person" }) {
  return (
    <Panel>
      <ol className="space-y-4">
        {t.messages.map((m) => {
          const me = (m.role === "owner") === (mine === "owner");
          return (
            <li key={m.id} className={`flex flex-col ${me ? "items-end" : "items-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 whitespace-pre-wrap ${me ? "rounded-br-sm bg-neel text-on-neel" : "rounded-bl-sm bg-steam"}`}>{m.body}</div>
              <p className="num mt-1 text-[0.95rem] text-ink-2">{me ? "You" : m.name}, {fmtStamp(m.at)}</p>
            </li>
          );
        })}
      </ol>
      <div className="mt-6 border-t border-line pt-5">
        <SpecForm key={t.messages.length} action={reply.bind(null, t.ticket.id)} submit="Send reply" success="Reply sent" fields={[{ name: "body", label: t.ticket.status === "closed" ? "Write to open it again" : "Your reply", type: "textarea" }]} />
      </div>
    </Panel>
  );
}
async function reply(ticketId: number, v: { body: string }) {
  "use server";
  return replyTicketAction(ticketId, v.body);
}
