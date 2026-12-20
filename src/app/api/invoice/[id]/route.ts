import { getDb } from "@/db";
import { currentUser, loadSettings } from "@/lib/session";
import { invoicePdf } from "@/server/invoice";
import { fullOrder } from "@/server/read";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const f = user && (await fullOrder(await getDb(), Number((await params).id)));
  if (!f || !(user.role === "owner" || (user.role === "customer" && f.order.customerId === user.id))) return new Response("Not found", { status: 404 });
  const pdf = await invoicePdf(f, await loadSettings());
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="${f.order.number}.pdf"` } });
}
