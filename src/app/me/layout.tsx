import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PanelFrame } from "@/components/panel";
import { currentUser } from "@/lib/session";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <PanelFrame user={user}>{children}</PanelFrame>;
}
