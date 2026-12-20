import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { getDb } from "@/db";
import { isDemo } from "@/lib/session";
import type { Ctx } from "@/server/ctx";
import { dailyJob } from "@/server/daily";
import { fillDemo } from "@/server/demo";
import { sendPush } from "@/server/push";

export const maxDuration = 300;

/** The host calls this once a day with the CRON_SECRET. Nobody else can. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== want.length || !timingSafeEqual(given, want)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  if (isDemo()) {
    // The public demo starts fresh every night. This refuses to run when a real owner exists.
    await fillDemo(db);
    return Response.json({ ok: true, demo: "fresh" });
  }
  const ctx: Ctx = { db, actor: { id: 0, name: "Daily job", role: "owner" }, outbox: [] };
  const done = await dailyJob(ctx);
  if (ctx.outbox.length) after(() => sendPush(db, ctx.outbox));
  return Response.json({ ok: true, ...done });
}
