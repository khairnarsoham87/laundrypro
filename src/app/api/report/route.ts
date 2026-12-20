import { getDb } from "@/db";
import { currentUser, loadSettings } from "@/lib/session";
import { reportExcel } from "@/server/excel";
import { readRange } from "@/server/reports";

export async function GET(req: Request) {
  const user = await currentUser();
  if (user?.role !== "owner") return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const range = readRange({ from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  const file = await reportExcel(await getDb(), range, (await loadSettings()).businessName);
  return new Response(new Uint8Array(file), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="report-${range.from}-to-${range.to}.xlsx"` } });
}
