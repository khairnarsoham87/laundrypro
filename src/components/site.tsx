import Link from "next/link";
import type { ReactNode } from "react";
import { slotLabel } from "@/lib/dates";
import { currentUser, HOME, loadSettings } from "@/lib/session";
import { Logo } from "./care";
import { ThemeButton } from "./providers";
import { ButtonLink } from "./ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export async function Site({ children }: { children: ReactNode }) {
  const [s, user] = await Promise.all([loadSettings(), currentUser()]);
  const links = [["/services", "Services and prices"], ["/#how", "How it works"], ["/install", "Get the app"]];
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
          <Link href="/" className="min-w-0 rounded-lg"><Logo name={s.businessName} /></Link>
          <nav aria-label="Main" className="ml-6 hidden gap-1 md:flex">{links.map(([h, l]) => <Link key={h} href={h} className="flex min-h-10 items-center rounded-lg px-3 text-ink-2 hover:bg-steam hover:text-ink">{l}</Link>)}</nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeButton />
            {user ? <ButtonLink href={HOME[user.role]}>Open my panel</ButtonLink> : <><ButtonLink look="ghost" href="/login">Log in</ButtonLink><ButtonLink href="/register" className="hidden! sm:inline-flex!">Create account</ButtonLink></>}
          </div>
        </div>
      </header>
      <main className="page-in grow">{children}</main>
      <footer className="border-t border-line bg-sheet">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
          <div><Logo name={s.businessName} /><p className="mt-3 max-w-xs text-ink-2">{s.tagline}</p></div>
          <div className="text-ink-2">
            <p className="mb-1 font-semibold text-ink">Hours</p>
            <p>{slotLabel(`${s.slots[0].split("-")[0]}-${s.slots.at(-1)!.split("-")[1]}`)}</p>
            <p>{s.closedDays.length ? `Closed on ${s.closedDays.map((d) => DAYS[d]).join(", ")}` : "Open every day"}</p>
          </div>
          <div className="text-ink-2">
            <p className="mb-1 font-semibold text-ink">Contact</p>
            {s.phone && <p><a className="hover:underline" href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a></p>}
            {s.email && <p><a className="hover:underline" href={`mailto:${s.email}`}>{s.email}</a></p>}
            {s.address && <p>{s.address}</p>}
            <p className="mt-2 flex flex-wrap gap-x-4">{links.map(([h, l]) => <Link key={h} href={h} className="inline-flex min-h-9 items-center hover:underline">{l}</Link>)}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** The frame for log in, sign up and the other single-form pages. */
export async function DoorPage({ title, intro, children, after }: { title: string; intro?: ReactNode; children: ReactNode; after?: ReactNode }) {
  const s = await loadSettings();
  return (
    <main className="neel-water relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div className="absolute top-3 right-3 text-white [&_button:hover]:bg-white/15"><ThemeButton /></div>
      <div className="w-full max-w-md text-ink">
        <Link href="/" className="mx-auto mb-5 block w-fit rounded-lg text-white"><Logo name={s.businessName} /></Link>
        <div className="sheet rounded-3xl! p-6 shadow-lift! sm:p-8">
          <h1 className="wide text-2xl">{title}</h1>
          {intro && <div className="mt-2 text-ink-2">{intro}</div>}
          <div className="mt-6">{children}</div>
        </div>
        {after && <div className="mt-5 text-center text-white">{after}</div>}
      </div>
    </main>
  );
}
