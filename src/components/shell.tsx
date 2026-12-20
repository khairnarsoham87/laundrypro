"use client";

import { Bell, CalendarPlus, ChartNoAxesColumn, ClipboardList, Gift, House, IdCard, LayoutDashboard, LifeBuoy, ListChecks, LogOut, Menu, Percent, ReceiptIndianRupee, ScrollText, Settings, Shirt, Star, TicketPercent, UserRound, Users, Wallet, WalletCards } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { logoutAction } from "@/actions/auth";
import type { Role } from "@/db/schema";
import { Logo } from "./care";
import { Modal } from "./forms";
import { ThemeButton } from "./providers";

type Item = { href: string; label: string; icon: typeof Bell; exact?: boolean };
const NAV: Record<Role, { main: Item[]; tabs: Item[] }> = {
  owner: {
    main: [
      { href: "/owner", label: "Dashboard", icon: LayoutDashboard, exact: true }, { href: "/owner/orders", label: "Orders", icon: ClipboardList }, { href: "/owner/customers", label: "Customers", icon: Users },
      { href: "/owner/staff", label: "Delivery staff", icon: IdCard }, { href: "/owner/services", label: "Services and prices", icon: Shirt }, { href: "/owner/payments", label: "Payments", icon: Wallet },
      { href: "/owner/expenses", label: "Expenses", icon: ReceiptIndianRupee }, { href: "/owner/reports", label: "Reports", icon: ChartNoAxesColumn }, { href: "/owner/coupons", label: "Coupons", icon: TicketPercent },
      { href: "/owner/plans", label: "Membership plans", icon: WalletCards }, { href: "/owner/reviews", label: "Reviews", icon: Star }, { href: "/owner/support", label: "Support", icon: LifeBuoy },
      { href: "/owner/activity", label: "Activity log", icon: ScrollText }, { href: "/owner/settings", label: "Settings", icon: Settings },
    ],
    tabs: [{ href: "/owner", label: "Home", icon: LayoutDashboard, exact: true }, { href: "/owner/orders", label: "Orders", icon: ClipboardList }, { href: "/owner/payments", label: "Payments", icon: Wallet }, { href: "/owner/staff", label: "Staff", icon: IdCard }],
  },
  customer: {
    main: [{ href: "/app", label: "Home", icon: House, exact: true }, { href: "/app/orders", label: "My orders", icon: ClipboardList }, { href: "/app/offers", label: "Offers", icon: Percent }, { href: "/app/rewards", label: "Rewards", icon: Gift }, { href: "/app/plans", label: "Plans", icon: WalletCards }, { href: "/app/addresses", label: "Addresses", icon: House }, { href: "/app/help", label: "Help", icon: LifeBuoy }],
    tabs: [{ href: "/app", label: "Home", icon: House, exact: true }, { href: "/app/orders", label: "Orders", icon: ClipboardList }, { href: "/app/book", label: "Book", icon: CalendarPlus }, { href: "/app/rewards", label: "Rewards", icon: Gift }],
  },
  delivery: {
    main: [{ href: "/rider", label: "Today", icon: ListChecks, exact: true }, { href: "/rider/history", label: "History", icon: ClipboardList }, { href: "/rider/earnings", label: "Earnings", icon: Wallet }, { href: "/rider/help", label: "Help", icon: LifeBuoy }],
    tabs: [{ href: "/rider", label: "Today", icon: ListChecks, exact: true }, { href: "/rider/history", label: "History", icon: ClipboardList }, { href: "/rider/earnings", label: "Earnings", icon: Wallet }],
  },
};

/** Checks for news while the screen is open, and refreshes what is on it. */
function useNews(unread: number, last: number) {
  const [live, setLive] = useState({ from: unread, count: unread });
  const seen = useRef(last);
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    const look = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (stopped) return;
        if (res.status === 401) { router.refresh(); return; }
        const d: { unread: number; last: { id: number; title: string; body: string; url: string } | null } = await res.json();
        setLive({ from: unread, count: d.unread });
        if (d.last && d.last.id > seen.current) {
          seen.current = d.last.id;
          const { title, body, url } = d.last;
          toast(title, { description: body, action: { label: "Open", onClick: () => router.push(url) } });
          router.refresh();
        }
      } catch { /* offline: the next look will try again */ }
    };
    const timer = setInterval(look, 10_000);
    document.addEventListener("visibilitychange", look);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [router, unread]);
  // A fresh page brings its own number, which is newer than the last look.
  return live.from === unread ? live.count : unread;
}

export function Shell({ role, name, business, unread, last, notice, children }: { role: Role; name: string; business: string; unread: number; last: number; notice?: ReactNode; children: ReactNode }) {
  const path = usePathname();
  const count = useNews(unread, last);
  const [menu, setMenu] = useState(false);
  const { main, tabs } = NAV[role];
  const owner = role === "owner";
  const on = (i: Item) => (i.exact ? path === i.href : path.startsWith(i.href));
  const home = main[0].href;

  const bell = (
    <Link href="/me/notifications" aria-label={count ? `Notifications, ${count} unread` : "Notifications"} className="relative grid size-11 place-items-center rounded-xl hover:bg-steam">
      <Bell className="size-5.5" aria-hidden="true" />
      {count > 0 && <span className="num absolute top-1 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-stitch px-1 text-sm leading-none font-semibold text-[#2b1a00]">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
  const list = (items: Item[], close?: () => void) => items.map((i) => (
    <Link key={i.href} href={i.href} onClick={close} aria-current={on(i) ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-ink-2 transition-colors hover:bg-steam hover:text-ink aria-[current=page]:bg-neel aria-[current=page]:text-on-neel">
      <i.icon className="size-5 shrink-0" aria-hidden="true" />{i.label}
    </Link>
  ));

  return (
    <div className={owner ? "lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]" : ""}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-sheet focus:px-4 focus:py-2">Skip to content</a>
      {owner && (
        <aside className="no-print sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto border-r border-line bg-sheet p-4 lg:flex">
          <Link href={home} className="rounded-lg"><Logo name={business} /></Link>
          <nav aria-label="Owner panel" className="flex flex-col gap-0.5">{list(main)}</nav>
        </aside>
      )}
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="glass no-print sticky top-0 z-30 border-b border-line">
          <div className={`mx-auto flex h-16 items-center gap-2 px-4 sm:px-6 ${owner ? "" : "max-w-6xl"}`}>
            <Link href={home} className={`min-w-0 rounded-lg ${owner ? "lg:hidden" : ""}`}><Logo name={business} /></Link>
            {!owner && <nav aria-label="Main" className="ml-4 hidden gap-0.5 lg:flex">{main.map((i) => <Link key={i.href} href={i.href} aria-current={on(i) ? "page" : undefined} className="flex min-h-10 items-center rounded-lg px-3 text-ink-2 hover:bg-steam hover:text-ink aria-[current=page]:bg-steam aria-[current=page]:font-medium aria-[current=page]:text-ink">{i.label}</Link>)}</nav>}
            <div className="ml-auto flex items-center">
              <ThemeButton />{bell}
              <Link href="/me" aria-label={`Account of ${name}`} className="ml-1 hidden min-h-11 max-w-44 items-center gap-2 rounded-xl px-2 hover:bg-steam sm:flex"><UserRound className="size-5.5 shrink-0" aria-hidden="true" /><span className="truncate">{name}</span></Link>
              <form action={logoutAction} className="hidden sm:block"><button aria-label="Log out" title="Log out" className="grid size-11 place-items-center rounded-xl hover:bg-steam"><LogOut className="size-5" aria-hidden="true" /></button></form>
            </div>
          </div>
        </header>
        {notice}
        <main id="main" key={path} className={`page-in mx-auto w-full grow px-4 pt-6 pb-28 sm:px-6 lg:pb-12 ${owner ? "max-w-7xl" : "max-w-6xl"}`}>{children}</main>
      </div>
      <nav aria-label="Quick links" className="glass no-print fixed inset-x-0 bottom-0 z-30 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto flex max-w-lg">
          {tabs.map((i) => (
            <Link key={i.href} href={i.href} aria-current={on(i) ? "page" : undefined} className="group flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[0.9rem] text-ink-2 aria-[current=page]:font-semibold aria-[current=page]:text-ink">
              <span className="grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 group-aria-[current=page]:bg-neel group-aria-[current=page]:text-on-neel"><i.icon className="size-5.5" aria-hidden="true" /></span>{i.label}
            </Link>
          ))}
          <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[0.9rem] text-ink-2"><span className="grid h-8 w-14 place-items-center"><Menu className="size-5.5" aria-hidden="true" /></span>More</button>
        </div>
      </nav>
      <Modal open={menu} onClose={() => setMenu(false)} title={business}>
        <nav aria-label="All pages" className="flex flex-col gap-0.5">
          {list([...main, { href: "/me", label: "My account", icon: UserRound }], () => setMenu(false))}
          <form action={logoutAction}><button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-red hover:bg-red-soft"><LogOut className="size-5" aria-hidden="true" />Log out</button></form>
        </nav>
      </Modal>
    </div>
  );
}
