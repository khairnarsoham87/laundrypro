import { addDays, slotOpen, today, weekday } from "./dates";
import type { Settings } from "./settings";

type Hours = Pick<Settings, "slots" | "closedDays">;
export const MAX_PICKUP_DAYS = 14;

export const openSlots = (s: Hours, day: string, now = new Date()) =>
  s.closedDays.includes(weekday(day)) ? [] : s.slots.filter((slot) => slotOpen(day, slot, now));

/** The slowest service decides. Express halves the time, but never to less than one day. */
export function earliestDelivery(pickup: string, hours: number[], express: boolean, s: Hours) {
  const longest = Math.max(24, ...hours) * (express ? 0.5 : 1);
  let day = addDays(pickup, Math.max(1, Math.ceil(longest / 24)));
  while (s.closedDays.includes(weekday(day))) day = addDays(day, 1);
  return day;
}
export function pickupDays(s: Hours, count = 7, now = new Date()) {
  const out: string[] = [];
  for (let i = 0; i <= MAX_PICKUP_DAYS && out.length < count; i++) {
    const day = addDays(today(now), i);
    if (openSlots(s, day, now).length) out.push(day);
  }
  return out;
}
export function deliveryDays(first: string, s: Hours, count = 7) {
  const out: string[] = [];
  for (let i = 0; out.length < count; i++) {
    const day = addDays(first, i);
    if (!s.closedDays.includes(weekday(day))) out.push(day);
  }
  return out;
}
