"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { finishOnlineAction, reviewAction, startOnlineAction, submitUpiAction } from "@/actions/customer";
import { rupees } from "@/lib/money";
import { PhotoInput, Spinner, StarInput, useAct } from "./forms";
import { Button, inputClass } from "./ui";

/** Asks the server again every few seconds while something on the page is moving. */
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

export function UpiForm({ orderId, membershipId, photo = true }: { orderId?: number; membershipId?: number; photo?: boolean }) {
  const [reference, setReference] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const { act, busy, error } = useAct();
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); act(() => submitUpiAction({ orderId, membershipId, reference, photo: photos[0] }), { success: "Sent. We will check it and tell you.", quiet: true }); }}>
      <div>
        <label htmlFor="utr" className="mb-1 block font-medium">UPI reference number</label>
        <input id="utr" className={inputClass} inputMode="numeric" autoComplete="off" maxLength={40} value={reference} onChange={(e) => setReference(e.target.value)} aria-describedby="utr-h" />
        <p id="utr-h" className="mt-1 text-[0.95rem] text-ink-2">12 digits. Your payment app shows it after you pay.</p>
      </div>
      {photo && orderId && <PhotoInput label="Screenshot (optional)" photos={photos} onChange={setPhotos} max={1} />}
      {error && <p role="alert" className="font-medium text-red">{error}</p>}
      <Button type="submit" disabled={busy || reference.trim().length < 8} className="self-start">{busy && <Spinner />}I have paid</Button>
    </form>
  );
}

type RazorpayAnswer = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } } }

const loadRazorpay = () => new Promise<void>((ok, fail) => {
  if (window.Razorpay) return ok();
  const s = document.createElement("script");
  s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = () => ok();
  s.onerror = () => fail(new Error("blocked"));
  document.head.append(s);
});

export function PayOnline({ orderId, due, name }: { orderId: number; due: number; name: string }) {
  const { act, busy } = useAct();
  const pay = () => act(() => startOnlineAction(orderId), {
    done: async (d) => {
      try { await loadRazorpay(); } catch { toast.error("The payment window could not open. Check your internet."); return; }
      new window.Razorpay!({
        key: d.key, order_id: d.gatewayOrder, amount: d.amount, currency: "INR", name, description: d.number, theme: { color: "#2142c7" },
        handler: (r: RazorpayAnswer) => act(() => finishOnlineAction({ orderId, gatewayOrder: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }), { success: "Payment received" }),
      }).open();
    },
  });
  return <Button onClick={pay} disabled={busy}>{busy && <Spinner />}Pay {rupees(due)} online</Button>;
}

export function ReviewForm({ orderId, staffName }: { orderId: number; staffName: string | null }) {
  const [rating, setRating] = useState(0);
  const [staffRating, setStaffRating] = useState(0);
  const [comment, setComment] = useState("");
  const { act, busy, error } = useAct();
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); act(() => reviewAction({ orderId, rating, staffRating: staffRating || null, comment }), { success: "Thank you for the review", quiet: true }); }}>
      <StarInput label="How clean were the clothes?" value={rating} onChange={setRating} />
      {staffName && <StarInput label={`How was ${staffName.split(" ")[0]}, who delivered them?`} value={staffRating} onChange={setStaffRating} />}
      <div>
        <label htmlFor="review" className="mb-1 block font-medium">Tell us more <span className="font-normal text-ink-2">(optional)</span></label>
        <textarea id="review" rows={3} maxLength={600} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      {error && <p role="alert" className="font-medium text-red">{error}</p>}
      <Button type="submit" disabled={busy || !rating} className="self-start">{busy && <Spinner />}Send review</Button>
    </form>
  );
}

export function ShareCode({ code, points }: { code: string; points: number }) {
  const share = async () => {
    const url = `${window.location.origin}/register?code=${code}`;
    const text = `Use my code ${code} for your first laundry order. We both get ${points} points.`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); toast.success("Link copied"); }
    } catch (e) { if ((e as Error).name !== "AbortError") toast.error("The link could not be copied."); }
  };
  return <Button onClick={share}>Share your link</Button>;
}
