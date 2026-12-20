import { createHash, randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, count, eq, gt, lt, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { loginAttempts, sessions, staff, users, type Role } from "@/db/schema";
import { allow, log, need, tx, UserError, type Actor, type Ctx } from "./ctx";

const DAYS = 30;
const MAX_TRIES = 6;
const LOCK_MINUTES = 15;
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const WRONG = "The mobile number or password is not correct.";
// Compared when the number is unknown, so the answer takes the same time either way.
const DUMMY = bcrypt.hashSync("no-such-account", 10);

export type SessionUser = typeof users.$inferSelect;

/** Accepts 98765 43210, +91 98765 43210 and 098765 43210. */
export function cleanPhone(v: string) {
  const d = v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(d)) throw new UserError("Enter a 10-digit Indian mobile number.");
  return d;
}
function checkPassword(p: string) {
  if (p.length < 8) throw new UserError("Use at least 8 characters for the password.");
  if (p.length > 72) throw new UserError("Use 72 characters or fewer for the password.");
}
const code = () => Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("");

async function insertUser(db: DB, v: { role: Role; name: string; phone: string; email?: string; password: string; referredBy?: number; mustChangePassword?: boolean; demo?: boolean }) {
  const name = v.name.trim();
  if (name.length < 2) throw new UserError("Enter the full name.");
  const phone = v.demo ? v.phone : cleanPhone(v.phone);
  checkPassword(v.password);
  const [row] = await db.insert(users).values({
    role: v.role, name: name.slice(0, 80), phone, email: v.email?.trim().slice(0, 120) || null, passwordHash: await bcrypt.hash(v.password, 10),
    referralCode: code(), referredBy: v.referredBy, mustChangePassword: v.mustChangePassword ?? false, demo: v.demo ?? false,
  }).onConflictDoNothing({ target: users.phone }).returning();
  if (!row) throw new UserError("This mobile number already has an account. Log in instead.");
  return row;
}

export async function register(db: DB, v: { name: string; phone: string; email?: string; password: string; referral?: string }) {
  let referredBy: number | undefined;
  const given = v.referral?.trim().toUpperCase();
  if (given) {
    const [friend] = await db.select({ id: users.id }).from(users).where(and(eq(users.referralCode, given), eq(users.role, "customer")));
    referredBy = need(friend, "That referral code was not found. Check it, or leave it empty.").id;
  }
  return insertUser(db, { ...v, role: "customer", referredBy });
}

export async function hasOwner(db: DB) {
  const [row] = await db.select({ n: count() }).from(users).where(eq(users.role, "owner"));
  return row.n > 0;
}
/** Only works while no owner exists. Online it also needs SETUP_CODE, so a stranger cannot claim a new site. */
export async function createFirstOwner(db: DB, v: { name: string; phone: string; password: string; code?: string }) {
  const wanted = process.env.SETUP_CODE;
  if (process.env.DATABASE_URL && !wanted) throw new UserError("Set SETUP_CODE on the server first. The README explains how.");
  if (wanted && v.code?.trim() !== wanted) throw new UserError("The setup code is not correct.");
  return db.transaction(async (t) => {
    await t.execute(sql`select pg_advisory_xact_lock(7301)`);
    if (await hasOwner(t as DB)) throw new UserError("The owner account is already set up. Log in instead.");
    return insertUser(t as DB, { ...v, role: "owner" });
  });
}

async function countTry(db: DB, key: string) {
  const until = new Date(Date.now() + LOCK_MINUTES * 60_000);
  const [row] = await db.insert(loginAttempts).values({ key, count: 1, resetAt: until }).onConflictDoUpdate({
    target: loginAttempts.key,
    set: {
      count: sql`case when ${loginAttempts.resetAt} < now() then 1 else ${loginAttempts.count} + 1 end`,
      resetAt: sql`case when ${loginAttempts.resetAt} < now() then excluded.reset_at else ${loginAttempts.resetAt} end`,
    },
  }).returning();
  return row.count;
}

/** Slows down someone who sends the same form again and again. */
export async function limit(db: DB, key: string, max: number) {
  if ((await countTry(db, key)) > max) throw new UserError(`Too many tries. Wait ${LOCK_MINUTES} minutes, then try again.`);
}

export async function login(db: DB, v: { phone: string; password: string }) {
  let phone: string;
  try { phone = cleanPhone(v.phone); } catch { throw new UserError(WRONG); }
  const key = `login:${phone}`;
  if ((await countTry(db, key)) > MAX_TRIES) throw new UserError(`Too many tries. Wait ${LOCK_MINUTES} minutes, then try again.`);
  const [user] = await db.select().from(users).where(eq(users.phone, phone));
  const ok = await bcrypt.compare(v.password.slice(0, 72), user?.passwordHash ?? DUMMY);
  if (!user || !ok || user.demo) throw new UserError(WRONG);
  if (!user.active) throw new UserError("This account is switched off. Ask the laundry to turn it on.");
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
  return user;
}

export async function openSession(db: DB, userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 86_400_000);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}
export async function readSession(db: DB, token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const [row] = await db.select({ user: users }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), eq(users.active, true)));
  return row?.user ?? null;
}
export const closeSession = (db: DB, token: string) => db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));

export async function changePassword(ctx: Ctx, v: { current: string; next: string }, keepToken?: string) {
  const [me] = await ctx.db.select().from(users).where(eq(users.id, ctx.actor.id));
  if (me.demo) throw new UserError("Sample accounts have no password to change.");
  if (!(await bcrypt.compare(v.current, me.passwordHash))) throw new UserError("The current password is not correct.");
  checkPassword(v.next);
  if (v.next === v.current) throw new UserError("Choose a password that is different from the current one.");
  await ctx.db.update(users).set({ passwordHash: await bcrypt.hash(v.next, 10), mustChangePassword: false }).where(eq(users.id, me.id));
  await ctx.db.delete(sessions).where(and(eq(sessions.userId, me.id), ne(sessions.tokenHash, hashToken(keepToken ?? ""))));
}
export async function updateProfile(ctx: Ctx, v: { name: string; email: string }) {
  const name = v.name.trim();
  if (name.length < 2) throw new UserError("Enter your full name.");
  const email = v.email.trim();
  if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new UserError("That email address does not look right.");
  await ctx.db.update(users).set({ name: name.slice(0, 80), email: email || null }).where(eq(users.id, ctx.actor.id));
}

const tempPassword = () => `${code().toLowerCase()}${randomInt(1000, 9999)}`;

export async function addStaff(ctx: Ctx, v: { name: string; phone: string; vehicle: string; area: string; perTrip: number }) {
  allow(ctx, "owner");
  const password = tempPassword();
  const id = await tx(ctx, async (c) => {
    const user = await insertUser(c.db, { role: "delivery", name: v.name, phone: v.phone, password, mustChangePassword: true });
    await c.db.insert(staff).values({ userId: user.id, vehicle: v.vehicle.trim(), area: v.area.trim(), perTrip: v.perTrip });
    await log(c, "Added delivery staff", user.name, `/owner/staff/${user.id}`);
    return user.id;
  });
  return { id, password };
}
export async function updateStaff(ctx: Ctx, id: number, v: { name: string; vehicle: string; area: string; perTrip: number }) {
  allow(ctx, "owner");
  await tx(ctx, async (c) => {
    const [u] = await c.db.update(users).set({ name: v.name.trim() }).where(and(eq(users.id, id), eq(users.role, "delivery"))).returning();
    need(u);
    await c.db.update(staff).set({ vehicle: v.vehicle.trim(), area: v.area.trim(), perTrip: v.perTrip }).where(eq(staff.userId, id));
    await log(c, "Changed staff details", u.name, `/owner/staff/${id}`);
  });
}
export async function resetPassword(ctx: Ctx, userId: number) {
  allow(ctx, "owner");
  const password = tempPassword();
  await tx(ctx, async (c) => {
    const [u] = await c.db.update(users).set({ passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true })
      .where(and(eq(users.id, userId), ne(users.role, "owner"))).returning();
    need(u);
    if (u.demo) throw new UserError("Sample accounts have no password to reset.");
    await c.db.delete(sessions).where(eq(sessions.userId, userId));
    await c.db.delete(loginAttempts).where(eq(loginAttempts.key, `login:${u.phone}`));
    await log(c, "Reset a password", u.name);
  });
  return password;
}
export const asActor = (u: { id: number; name: string; role: Role }): Actor => ({ id: u.id, name: u.name, role: u.role });

/** Sample people for the demo. They have no usable password and open only from the demo buttons. */
export async function addDemoUser(db: DB, v: { role: Role; name: string; phone: string; email?: string }) {
  return insertUser(db, { ...v, password: randomBytes(24).toString("base64url"), demo: true });
}
