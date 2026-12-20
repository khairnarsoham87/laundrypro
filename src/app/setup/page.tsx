import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetupForm } from "@/components/auth-forms";
import { DoorPage } from "@/components/site";
import { getDb } from "@/db";
import { hasOwner } from "@/server/accounts";

export const metadata: Metadata = { title: "Owner setup" };
export default async function Setup() {
  if (await hasOwner(await getDb())) redirect("/login");
  return <DoorPage title="Set up the owner" intro="This page works once. After that it closes for good."><SetupForm needCode={!!process.env.SETUP_CODE || !!process.env.DATABASE_URL} /></DoorPage>;
}
