import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth-forms";
import { DoorPage } from "@/components/site";
import { Note } from "@/components/ui";
import { safeNext } from "@/lib/next-url";
import { currentUser, HOME, isDemo } from "@/lib/session";

export const metadata: Metadata = { title: "Create an account" };
export default async function Register({ searchParams }: { searchParams: Promise<{ next?: string; code?: string }> }) {
  const user = await currentUser();
  const q = await searchParams;
  if (user) redirect(HOME[user.role]);
  return (
    <DoorPage title="Create your account" intro="For customers. Delivery staff get their login from the owner." after={<p>Already have an account? <Link className="font-semibold underline" href="/login">Log in</Link></p>}>
      {isDemo() && <Note tone="marigold" className="mb-5">This is a demo. It starts again every night, and anyone can see it, so do not use your real name or number.</Note>}
      <RegisterForm next={safeNext(q.next)} referral={q.code?.slice(0, 12)} />
    </DoorPage>
  );
}
