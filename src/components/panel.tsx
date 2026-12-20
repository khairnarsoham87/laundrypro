import { and, count, desc, eq, isNull } from "drizzle-orm";
import type { ReactNode } from "react";
import { getDb } from "@/db";
import { notifications, type Role } from "@/db/schema";
import { isDemo, loadSettings } from "@/lib/session";
import { Shell } from "./shell";

/** The frame around every panel page. */
export async function PanelFrame({ user, children }: { user: { id: number; name: string; role: Role }; children: ReactNode }) {
  const db = await getDb();
  const [[{ n }], [last], s] = await Promise.all([
    db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
    db.select({ id: notifications.id }).from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.id)).limit(1),
    loadSettings(),
  ]);
  return (
    <Shell role={user.role} name={user.name} business={s.businessName} unread={n} last={last?.id ?? 0}
      notice={isDemo() ? <p className="bg-stitch-soft px-4 py-2 text-center text-[0.95rem] text-stitch-text">This is a demo that starts again every night. Anyone with the link can see it, so do not enter real details.</p> : null}>
      {children}
    </Shell>
  );
}
