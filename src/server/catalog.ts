import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { categories, plans, reviews, services, users } from "@/db/schema";

export async function getCatalog(db: DB, all = false) {
  const [cats, list] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sort), asc(categories.id)),
    db.select().from(services).where(all ? undefined : eq(services.active, true)).orderBy(asc(services.sort), asc(services.id)),
  ]);
  return cats.map((c) => ({ ...c, services: list.filter((s) => s.categoryId === c.id) })).filter((c) => all || c.services.length);
}
export type Catalog = Awaited<ReturnType<typeof getCatalog>>;
export type Service = Catalog[number]["services"][number];

export const getPlans = (db: DB) => db.select().from(plans).where(eq(plans.active, true)).orderBy(asc(plans.price));

export async function getReviews(db: DB, limit = 3) {
  const [list, [sum]] = await Promise.all([
    db.select({ id: reviews.orderId, rating: reviews.rating, comment: reviews.comment, name: users.name }).from(reviews).innerJoin(users, eq(users.id, reviews.customerId))
      .where(and(eq(reviews.visible, true), sql`length(${reviews.comment}) > 10`)).orderBy(desc(reviews.createdAt)).limit(limit),
    db.select({ avg: sql<number | null>`avg(${reviews.rating})::float`, n: sql<number>`count(*)::int` }).from(reviews),
  ]);
  return { list: list.map((r) => ({ ...r, name: r.name.split(" ")[0] })), avg: sum.avg, n: sum.n };
}
