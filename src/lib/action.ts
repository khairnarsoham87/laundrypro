import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { ZodError } from "zod";
import { getDb } from "@/db";
import type { Role } from "@/db/schema";
import { asActor } from "@/server/accounts";
import { UserError, type Ctx } from "@/server/ctx";
import { sendPush } from "@/server/push";
import type { Result } from "./result";
import { currentUser } from "./session";

export function failure(e: unknown): { ok: false; error: string } {
  if (e instanceof UserError) return { ok: false, error: e.message };
  if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message ?? "Check the form and try again." };
  console.error(e);
  return { ok: false, error: "Something went wrong on our side. Nothing was changed. Try again." };
}

/** Every change goes through here: check the login, do the work, then send phone notifications. */
export async function run<T>(role: Role | Role[], work: (ctx: Ctx) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await currentUser();
    if (!user) return { ok: false, error: "You have been logged out. Log in again." };
    if (![role].flat().includes(user.role)) return { ok: false, error: "Your login does not allow this." };
    const ctx: Ctx = { db: await getDb(), actor: asActor(user), outbox: [] };
    const data = await work(ctx);
    if (ctx.outbox.length) after(() => sendPush(ctx.db, ctx.outbox));
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    return failure(e);
  }
}
