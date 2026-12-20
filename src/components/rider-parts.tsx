"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { acceptAction, deliverAction, locationAction, pickupAction, rejectAction } from "@/actions/rider";
import { qtyLabel, rupees } from "@/lib/money";
import { ActionButton, PhotoInput, SpecForm, type FieldSpec } from "./forms";
import { Note } from "./ui";

export const AnswerButtons = ({ id, kind }: { id: number; kind: string }) => (
  <div className="flex flex-wrap gap-2">
    <ActionButton action={() => acceptAction(id)} success="Trip accepted">Accept</ActionButton>
    <ActionButton look="line" action={(why) => rejectAction(id, why)} success="The owner is told" ask={{ label: "Why?", options: ["Too far away", "Vehicle problem", "Too many trips", "Not well"] }} confirm={{ title: `Reject this ${kind}?`, body: "The owner gives it to someone else.", yes: "Reject", danger: true }}>Reject</ActionButton>
  </div>
);

/** Sends the position while the trip page is open, so that the customer can see how far away it is. */
export function TripLocation({ id }: { id: number }) {
  const [state, setState] = useState<"starting" | "on" | "off">("starting");
  const last = useRef(0);
  useEffect(() => {
    if (!("geolocation" in navigator)) { const t = setTimeout(() => setState("off")); return () => clearTimeout(t); }
    const watch = navigator.geolocation.watchPosition((p) => {
      setState("on");
      if (Date.now() - last.current < 20_000) return;
      last.current = Date.now();
      locationAction(id, p.coords.latitude, p.coords.longitude).catch(() => { last.current = 0; });
    }, () => setState("off"), { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 });
    return () => navigator.geolocation.clearWatch(watch);
  }, [id]);
  return <p className="text-[0.95rem] text-ink-2" role="status">{state === "on" ? "The customer can see how far you are while this page is open." : state === "off" ? "Your location is off, so the customer cannot see how far you are. You can still finish the trip." : "Finding your location."}</p>;
}

type Item = { id: number; name: string; unit: "kg" | "piece"; qty: number };
export function PickupForm({ taskId, items }: { taskId: number; items: Item[] }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const router = useRouter();
  const fields: FieldSpec[] = items.map((i) => ({ name: String(i.id), label: i.name, half: true, type: i.unit === "kg" ? "kg" : "int", hint: i.unit === "kg" ? `Weigh it. Booked ${qtyLabel(i.qty, i.unit)}` : `Count them. Booked ${qtyLabel(i.qty, i.unit)}` }));
  const save = async (v: Record<string, number | undefined>) => {
    const r = await pickupAction({ taskId, items: items.map((i) => ({ id: i.id, qty: v[i.id] as number })), photos });
    if (r.ok) { toast.success(`Picked up. Final bill ${rupees(r.data)}`); router.push("/rider"); }
    return r;
  };
  return (
    <SpecForm fields={fields} values={Object.fromEntries(items.filter((i) => i.unit === "piece").map((i) => [String(i.id), i.qty]))} action={save as never} submit="Confirm pickup">
      <PhotoInput camera max={4} label="Photos of the clothes" photos={photos} onChange={setPhotos} />
    </SpecForm>
  );
}

export function DeliverForm({ taskId, due, upi }: { taskId: number; due: number; upi: boolean }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const router = useRouter();
  const fields: FieldSpec[] = [
    { name: "otp", label: "Delivery code from the customer", type: "tel", half: true, placeholder: "4 digits", autoComplete: "one-time-code", hint: "Ask for it after you hand over the clothes." },
    ...(due > 0 ? [{ name: "cash", label: "Cash you took", type: "money", half: true, hint: upi ? "Type 0 if the customer paid by UPI." : "Type 0 if you took nothing." } satisfies FieldSpec] : []),
  ];
  const save = async (v: { otp: string; cash?: number }) => {
    const r = await deliverAction({ taskId, otp: v.otp, cash: due > 0 ? (v.cash as number) : 0, photo: photos[0] });
    if (r.ok) { toast.success(r.data.paid ? "Delivered and paid. Well done." : "Delivered. Payment is still due."); router.push("/rider"); }
    return r;
  };
  return (
    <>
      {due > 0 ? <Note tone="marigold" className="mb-4"><p>Take</p><p className="num wide text-3xl font-semibold">{rupees(due)}</p></Note> : <Note tone="green" className="mb-4">Already paid. Do not take cash.</Note>}
      <SpecForm fields={fields} action={save as never} submit="Confirm delivery"><PhotoInput camera max={1} label="Photo at the door (optional)" photos={photos} onChange={setPhotos} /></SpecForm>
    </>
  );
}
