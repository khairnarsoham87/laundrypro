import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/auth-forms";
import { DoorPage } from "@/components/site";
import { currentUser, HOME } from "@/lib/session";

export const metadata: Metadata = { title: "New password" };
export default async function Password() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <DoorPage title="Choose your own password" intro={user.mustChangePassword ? "You are using a one-time password. Choose a new one to continue." : undefined}><PasswordForm done={HOME[user.role]} /></DoorPage>;
}
