import { expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openLocal } from "@/db";
import { orders, users } from "@/db/schema";
import { createFirstOwner, login } from "@/server/accounts";
import { fillDemo } from "@/server/demo";
import { dashboard, readRange, report, staffStats, staffTable } from "@/server/reports";

it("fills the demo, adds up in the reports, and can be repeated", async () => {
  const db = await openLocal();
  await fillDemo(db);
  await fillDemo(db);
  const r = await report(db, readRange({}, 40));
  expect(r.series.reduce((a, d) => a + d.revenue, 0)).toBe(r.now.revenue);
  expect(r.methods.reduce((a, m) => a + m.net, 0)).toBe(r.now.revenue);
  expect(r.now.orders).toBe((await db.select().from(orders)).length);
  const d = await dashboard(db);
  expect(d.open).toBe(7);
  expect(d.checks.n).toBe(1);
  const team = await staffTable(db, r.range);
  const stats = await staffStats(db, team[0].id);
  expect(stats.month.trips).toBeGreaterThanOrEqual(0);
  await expect(login(db, { phone: "0000000001", password: "" })).rejects.toThrow("not correct");
});
it("never erases a database that has a real owner", async () => {
  const db = await openLocal();
  await createFirstOwner(db, { name: "Real Owner", phone: "9000000001", password: "test-pass-1" });
  await expect(fillDemo(db)).rejects.toThrow("real owner");
  expect(await db.select().from(users).where(eq(users.role, "owner"))).toHaveLength(1);
});
