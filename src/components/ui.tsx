import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { OrderStatus } from "@/db/schema";
import { payState, STATUS, type Tone } from "@/lib/status";
import { Care } from "./care";

const BUTTON = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-medium whitespace-nowrap transition-[background-color,box-shadow,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-55";
const LOOK = {
  primary: "bg-neel text-on-neel hover:bg-neel-hover shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_8px_18px_-10px_var(--neel)]",
  soft: "bg-steam text-ink hover:bg-sheet-2",
  line: "border border-line-strong bg-sheet text-ink hover:bg-sheet-2",
  ghost: "text-neel-text hover:bg-steam",
  danger: "bg-red-soft text-red hover:brightness-95",
  white: "bg-white text-[#142a86] hover:bg-[#dfe8fc]",
};
export type Look = keyof typeof LOOK;
export const buttonClass = (look: Look = "primary", more = "") => `${BUTTON} ${LOOK[look]} ${more}`;

export const Button = ({ look = "primary", className = "", ...p }: ComponentProps<"button"> & { look?: Look }) => <button type="button" {...p} className={buttonClass(look, className)} />;
export const ButtonLink = ({ look = "primary", className = "", ...p }: ComponentProps<typeof Link> & { look?: Look }) => <Link {...p} className={buttonClass(look, className)} />;

const TONE: Record<Tone, string> = {
  neel: "bg-neel text-on-neel", steam: "bg-steam text-ink", marigold: "bg-stitch-soft text-stitch-text", green: "bg-green-soft text-green", red: "bg-red-soft text-red", grey: "bg-sheet-2 text-ink-2",
};
export const Badge = ({ tone = "steam", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={`narrow inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[0.95rem] font-medium whitespace-nowrap ${TONE[tone]} ${className}`}>{children}</span>
);
export const StatusBadge = ({ status, customer }: { status: OrderStatus; customer?: boolean }) => {
  const s = STATUS[status];
  return <Badge tone={s.tone}><Care name={s.icon} className="size-4" />{customer ? s.customer : s.label}</Badge>;
};
export const PayBadge = ({ order }: { order: { total: number; paid: number; status: OrderStatus } }) => {
  const p = payState(order);
  return <Badge tone={p.tone}>{p.label}</Badge>;
};

export const PageHead = ({ title, children, back }: { title: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div className="min-w-0">
      {back && <Link href={back.href} className="mb-1 inline-flex min-h-8 items-center text-neel-text hover:underline">Back to {back.label}</Link>}
      <h1 className="wide text-[1.7rem] sm:text-3xl">{title}</h1>
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </header>
);

export const Panel = ({ title, action, children, className = "", id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string }) => (
  <section id={id} className={`sheet min-w-0 p-4 sm:p-5 ${className}`}>
    {(title || action) && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">{title && <h2 className="text-xl">{title}</h2>}{action}</div>}
    {children}
  </section>
);

export const Empty = ({ icon = "tag", title, children, as: Title = "p" }: { icon?: string; title: string; children?: ReactNode; as?: "p" | "h1" }) => (
  <div className="flex flex-col items-center px-4 py-10 text-center">
    <span className="mb-4 grid size-16 place-items-center rounded-t-3xl rounded-b-lg border-2 border-dashed border-stitch text-neel-text"><Care name={icon} className="size-8" /></span>
    <Title className="text-lg font-semibold">{title}</Title>
    {children && <div className="mt-1 flex max-w-md flex-col items-center gap-4 text-ink-2">{children}</div>}
  </div>
);

export const Note = ({ tone = "steam", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <div className={`rounded-xl px-4 py-3 ${TONE[tone]} ${className}`}>{children}</div>
);

/** Label and value pairs, for bills and details. */
export const Pairs = ({ rows, className = "" }: { rows: ([ReactNode, ReactNode] | null | false | undefined)[]; className?: string }) => (
  <dl className={`divide-y divide-line ${className}`}>
    {rows.filter((r): r is [ReactNode, ReactNode] => !!r).map(([k, v], i) => (
      <div key={i} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-ink-2">{k}</dt><dd className="num min-w-0 text-right font-medium break-words">{v}</dd></div>
    ))}
  </dl>
);

export const Stars = ({ value, className = "" }: { value: number; className?: string }) => (
  <span className={`inline-flex items-center gap-0.5 text-stitch ${className}`} role="img" aria-label={`${value.toFixed(value % 1 ? 1 : 0)} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <svg key={n} viewBox="0 0 20 20" className="size-4.5" aria-hidden="true"><path d="M10 1.800l2.500 5.200 5.700.8-4.100 4 1 5.700L10 14.800l-5.100 2.700 1-5.700-4.100-4 5.700-.8z" fill={value >= n - 0.25 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.300" /></svg>
    ))}
  </span>
);

export const Skeleton = ({ className = "" }: { className?: string }) => <div className={`skeleton ${className}`} aria-hidden="true" />;
export const PageSkeleton = () => (
  <div role="status" aria-label="Loading">
    <Skeleton className="mb-6 h-9 w-56" />
    <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-2xl!" />)}</div>
    <Skeleton className="h-72 rounded-2xl!" />
  </div>
);

/** Page links that keep the filters in the address bar. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      {page > 1 ? <ButtonLink look="line" href={href(page - 1)}>Previous</ButtonLink> : <span />}
      <span className="num text-ink-2">Page {page} of {pages}</span>
      {page < pages ? <ButtonLink look="line" href={href(page + 1)}>Next</ButtonLink> : <span />}
    </nav>
  );
}
export const inputClass = "block min-h-11 w-full rounded-xl border border-line-strong bg-sheet px-3 py-2 text-ink placeholder:text-ink-2 focus:border-neel-text aria-[invalid=true]:border-red";
