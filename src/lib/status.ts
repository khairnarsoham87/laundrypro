import type { OrderStatus, TaskStatus } from "@/db/schema";

export type Tone = "neel" | "steam" | "marigold" | "green" | "red" | "grey";
export type CareIcon = "tag" | "scooter" | "bag" | "tub" | "iron" | "hanger" | "door" | "done" | "cross";

export const STATUS: Record<OrderStatus, { label: string; customer: string; tone: Tone; icon: CareIcon }> = {
  placed: { label: "New order", customer: "Order placed", tone: "marigold", icon: "tag" },
  pickup_assigned: { label: "Pickup assigned", customer: "Pickup arranged", tone: "steam", icon: "scooter" },
  picked_up: { label: "Picked up", customer: "Clothes picked up", tone: "steam", icon: "bag" },
  processing: { label: "In laundry", customer: "Being cleaned", tone: "neel", icon: "tub" },
  ready: { label: "Ready", customer: "Clean and packed", tone: "marigold", icon: "hanger" },
  delivery_assigned: { label: "Delivery assigned", customer: "Delivery arranged", tone: "steam", icon: "scooter" },
  out_for_delivery: { label: "Out for delivery", customer: "On the way to you", tone: "neel", icon: "scooter" },
  delivered: { label: "Delivered, payment due", customer: "Delivered, payment due", tone: "marigold", icon: "door" },
  completed: { label: "Completed", customer: "Completed", tone: "green", icon: "done" },
  cancelled: { label: "Cancelled", customer: "Cancelled", tone: "red", icon: "cross" },
};

/** The stages a customer sees, in order. */
export const STAGES: { key: string; label: string; icon: CareIcon; from: OrderStatus }[] = [
  { key: "placed", label: "Order placed", icon: "tag", from: "placed" },
  { key: "picked", label: "Picked up", icon: "bag", from: "picked_up" },
  { key: "clean", label: "Being cleaned", icon: "tub", from: "processing" },
  { key: "ready", label: "Packed", icon: "hanger", from: "ready" },
  { key: "way", label: "On the way", icon: "scooter", from: "out_for_delivery" },
  { key: "done", label: "Delivered", icon: "door", from: "delivered" },
];

const ORDER: OrderStatus[] = ["placed", "pickup_assigned", "picked_up", "processing", "ready", "delivery_assigned", "out_for_delivery", "delivered", "completed"];
export const reached = (now: OrderStatus, step: OrderStatus) => now !== "cancelled" && ORDER.indexOf(now) >= ORDER.indexOf(step);

export const OPEN_STATUSES: OrderStatus[] = ["placed", "pickup_assigned", "picked_up", "processing", "ready", "delivery_assigned", "out_for_delivery", "delivered"];
export const CUSTOMER_CAN_CANCEL: OrderStatus[] = ["placed", "pickup_assigned"];
export const OWNER_CAN_CANCEL: OrderStatus[] = ["placed", "pickup_assigned", "picked_up", "processing", "ready", "delivery_assigned"];
export const CAN_REWEIGH: OrderStatus[] = ["picked_up", "processing", "ready", "delivery_assigned"];
export const OPEN_TASKS: TaskStatus[] = ["assigned", "accepted", "on_way"];

export const TASK_LABEL: Record<TaskStatus, string> = {
  assigned: "Waiting for your answer", accepted: "Accepted", on_way: "On the way", done: "Done", rejected: "Rejected", cancelled: "Cancelled",
};

export function payState(o: { total: number; paid: number; status: OrderStatus }) {
  const due = o.status === "cancelled" ? 0 : Math.max(0, o.total - o.paid);
  const refund = o.status === "cancelled" ? o.paid : Math.max(0, o.paid - o.total);
  const label = refund > 0 ? "Refund due" : due === 0 && o.paid > 0 ? "Paid" : o.paid > 0 ? "Part paid" : o.status === "cancelled" ? "No payment" : "Unpaid";
  const tone: Tone = refund > 0 ? "red" : label === "Paid" ? "green" : label === "No payment" ? "grey" : "marigold";
  return { due, refund, label, tone };
}
