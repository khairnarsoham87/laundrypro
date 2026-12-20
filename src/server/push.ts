import { eq, inArray } from "drizzle-orm";
import { sendNotification } from "web-push";
import type { DB } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import type { Push } from "./ctx";

export const pushKey = () => (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null);

/** Sends to every phone and browser the person allowed. A failure here never affects the order. */
export async function sendPush(db: DB, list: Push[]) {
  const key = pushKey();
  if (!key || !list.length) return;
  try {
    const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, [...new Set(list.map((p) => p.userId))]));
    const vapidDetails = { subject: process.env.VAPID_SUBJECT || "https://localhost", publicKey: key, privateKey: process.env.VAPID_PRIVATE_KEY! };
    await Promise.all(list.flatMap((p) => subs.filter((s) => s.userId === p.userId).map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: p.title, body: p.body, url: p.url }), { vapidDetails, TTL: 86_400, timeout: 8000 });
      } catch (e) {
        // 404 and 410 mean the person removed the permission. Anything else is a fault that someone must see.
        const code = (e as { statusCode?: number }).statusCode;
        if (code !== 404 && code !== 410) console.error("Push not sent", code ?? "", (e as Error).message);
        else await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, s.endpoint));
      }
    })));
  } catch (e) { console.error("Push failed", e); }
}
