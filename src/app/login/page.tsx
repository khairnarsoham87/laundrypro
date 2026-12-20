import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoButtons, LoginForm } from "@/components/auth-forms";
import { DoorPage } from "@/components/site";
import { getDb } from "@/db";
import { safeNext } from "@/lib/next-url";
import { currentUser, HOME, isDemo } from "@/lib/session";
import { hasOwner } from "@/server/accounts";

export const metadata: Metadata = { title: "Log in" };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await currentUser();
  const next = safeNext((await searchParams).next);
  if (user) redirect(HOME[user.role]);
  const ready = await hasOwner(await getDb());
  return (
    <DoorPage title="Log in" intro="One login for customers, delivery staff and the owner."
      after={<p>New here? <Link className="font-semibold underline" href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Create an account</Link>{!ready && <> or <Link className="font-semibold underline" href="/setup">set up the owner</Link></>}</p>}>
      <LoginForm next={next} />
      <p className="mt-4 text-ink-2">Forgot your password? Call the laundry. They can give you a new one.</p>
      {isDemo() && <div className="mt-6 border-t border-line pt-5"><p className="mb-3 font-medium">Or open the demo as</p><DemoButtons /></div>}
    </DoorPage>
  );
}
