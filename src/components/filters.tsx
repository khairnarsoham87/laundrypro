import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, ButtonLink, inputClass } from "./ui";

export const Tabs = ({ tabs, now, label }: { tabs: { key: string; label: string; href: string; n?: number }[]; now: string; label: string }) => (
  <nav aria-label={label} className="scroll-hide -mx-4 mb-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
    {tabs.map((t) => (
      <Link key={t.key} href={t.href} scroll={false} aria-current={t.key === now ? "page" : undefined} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-ink-2 transition-colors hover:bg-steam aria-[current=page]:bg-ink aria-[current=page]:text-linen">
        {t.label}{t.n !== undefined && <span className="num narrow opacity-80">{t.n}</span>}
      </Link>
    ))}
  </nav>
);

/** A filter row that lives in the address bar, so a filtered list can be shared or reloaded. */
export const FilterBar = ({ action, children, clear }: { action: string; children: ReactNode; clear?: boolean }) => (
  <Form action={action} scroll={false} className="no-print mb-4 flex flex-wrap items-end gap-3">
    {children}
    <Button type="submit" look="soft">Show</Button>
    {clear && <ButtonLink look="ghost" href={action}>Clear</ButtonLink>}
  </Form>
);
export const FilterInput = ({ label, className = "", ...p }: { label: string } & React.ComponentProps<"input">) => (
  <label className={`min-w-0 ${className}`}><span className="mb-1 block text-[0.95rem] text-ink-2">{label}</span><input {...p} className={inputClass} /></label>
);
export const FilterSelect = ({ label, options, className = "", ...p }: { label: string; options: [string, string][] } & React.ComponentProps<"select">) => (
  <label className={`min-w-0 ${className}`}><span className="mb-1 block text-[0.95rem] text-ink-2">{label}</span><select {...p} className={inputClass}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
);

/** A table that scrolls sideways on a phone instead of breaking the page. */
export const Table = ({ head, children, label }: { head: (string | { label: string; right?: boolean })[]; children: ReactNode; label: string }) => (
  <div className="-mx-4 overflow-x-auto sm:-mx-5" tabIndex={0} role="region" aria-label={label}>
    <table className="w-full min-w-max border-collapse text-left">
      <thead><tr className="border-b border-line">{head.map((h, i) => { const c = typeof h === "string" ? { label: h, right: false } : h; return <th key={i} scope="col" className={`px-4 py-2 font-medium whitespace-nowrap text-ink-2 sm:px-5 ${c.right ? "text-right" : ""}`}>{c.label}</th>; })}</tr></thead>
      <tbody className="divide-y divide-line">{children}</tbody>
    </table>
  </div>
);
export const Td = ({ right, className = "", ...p }: React.ComponentProps<"td"> & { right?: boolean }) => <td {...p} className={`px-4 py-3 align-middle sm:px-5 ${right ? "num text-right" : ""} ${className}`} />;
