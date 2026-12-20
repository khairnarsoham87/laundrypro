import type { ReactNode } from "react";
import { PanelFrame } from "@/components/panel";
import { currentUser } from "@/lib/session";

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  // The page itself sends anyone else to the right place.
  return user?.role === "customer" ? <PanelFrame user={user}>{children}</PanelFrame> : children;
}
