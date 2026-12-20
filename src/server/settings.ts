import { eq } from "drizzle-orm";
import type { DB } from "@/db";
import { settings } from "@/db/schema";
import { settingsSchema, type Settings } from "@/lib/settings";
import { allow, log, tx, type Ctx } from "./ctx";

export async function getSettings(db: DB): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return settingsSchema.parse(row?.data ?? {});
}
export async function saveSettings(ctx: Ctx, change: Partial<Settings>) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const data = settingsSchema.parse({ ...(await getSettings(c.db)), ...change });
    await c.db.insert(settings).values({ id: 1, data }).onConflictDoUpdate({ target: settings.id, set: { data } });
    await log(c, "Changed business settings", Object.keys(change).join(", "), "/owner/settings");
  });
}
