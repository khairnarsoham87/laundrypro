import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { orders, photos, tasks } from "@/db/schema";
import { currentUser } from "@/lib/session";

/** A photo is shown only to the owner, to the customer of that order, and to the delivery person who handles it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const gone = new Response("Not found", { status: 404 });
  const id = Number((await params).id);
  const user = await currentUser();
  if (!user || !Number.isInteger(id)) return gone;
  const db = await getDb();
  const [row] = await db.select({ p: photos, customerId: orders.customerId }).from(photos).leftJoin(orders, eq(orders.id, photos.orderId)).where(eq(photos.id, id));
  if (!row) return gone;
  const allowed = user.role === "owner" || (user.role === "customer" && row.customerId === user.id)
    || (user.role === "delivery" && row.p.kind !== "payment" && row.p.orderId !== null && (await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.orderId, row.p.orderId), eq(tasks.staffId, user.id))).limit(1)).length > 0);
  if (!allowed) return gone;
  return new Response(new Uint8Array(row.p.data), { headers: { "Content-Type": row.p.mime, "Cache-Control": "private, max-age=3600", "Content-Disposition": "inline" } });
}
