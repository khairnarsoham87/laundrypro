"use server";

import { z } from "zod";
import { getDb } from "@/db";
import { run } from "@/lib/action";
import { currentUser } from "@/lib/session";
import { asActor } from "@/server/accounts";
import { answerTask, confirmDelivery, confirmPickup, setAvailable, shareLocation, startTrip } from "@/server/tasks";

const id = z.number().int().positive();
const photo = z.string().max(1_400_000);

export const acceptAction = async (taskId: number) => run("delivery", (c) => answerTask(c, id.parse(taskId), true));
export const rejectAction = async (taskId: number, reason: string) => run("delivery", (c) => answerTask(c, id.parse(taskId), false, z.string().max(300).parse(reason)));
export const startTripAction = async (taskId: number) => run("delivery", (c) => startTrip(c, id.parse(taskId)));
export const pickupAction = async (v: { taskId: number; items: { id: number; qty: number }[]; photos: string[] }) =>
  run("delivery", (c) => confirmPickup(c, z.object({ taskId: id, items: z.array(z.object({ id, qty: z.number({ error: "Enter the weight or count." }).int().min(0) })).max(60), photos: z.array(photo).max(4) }).parse(v)));
export const deliverAction = async (v: { taskId: number; otp: string; cash: number; photo?: string }) =>
  run("delivery", async (c) => {
    const o = await confirmDelivery(c, z.object({ taskId: id, otp: z.string().max(10), cash: z.number({ error: "Enter the cash you took, or 0." }).int().min(0), photo: photo.optional() }).parse(v));
    return { paid: o.status === "completed" };
  });
export const availableAction = async (on: boolean) => run("delivery", (c) => setAvailable(c, z.boolean().parse(on)));
/** Sent often during a trip, so it does not refresh any page. */
export async function locationAction(taskId: number, lat: number, lng: number) {
  const user = await currentUser();
  if (user?.role !== "delivery") return;
  const v = z.tuple([id, z.number(), z.number()]).safeParse([taskId, lat, lng]);
  if (v.success) await shareLocation({ db: await getDb(), actor: asActor(user), outbox: [] }, ...v.data);
}
