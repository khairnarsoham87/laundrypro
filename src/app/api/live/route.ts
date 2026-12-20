import { and, count, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { currentUser } from "@/lib/session";

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json(null, { status: 401 });
  const db = await getDb();
  const [[{ n }], [last]] = await Promise.all([
    db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt))),
    db.select({ id: notifications.id, title: notifications.title, body: notifications.body, url: notifications.url }).from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.id)).limit(1),
  ]);
  return Response.json({ unread: n, last: last ?? null }, { headers: { "Cache-Control": "no-store" } });
}
