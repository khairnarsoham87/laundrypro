import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export async function GET() {
  try {
    await (await getDb()).execute(sql`select count(*) from laundry.settings`);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("Health check failed", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
