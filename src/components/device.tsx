"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { subscribeAction, unsubscribeAction } from "@/actions/auth";
import { Switch } from "./forms";
import { Button, Panel } from "./ui";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Shown only where the browser can install the site itself. */
export function InstallButton() {
  const [ask, setAsk] = useState<Prompt | null>(null);
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setAsk(e as Prompt); };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  if (!ask) return null;
  return <Panel title="Install on this device"><p className="mb-4 text-ink-2">Adds the app to your home screen or desktop. Nothing to download.</p><Button onClick={async () => { await ask.prompt(); if ((await ask.userChoice).outcome === "accepted") setAsk(null); }}>Install now</Button></Panel>;
}

const toBytes = (v: string) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function PushSwitch({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<"checking" | "none" | "off" | "on" | "blocked">("checking");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      if (!publicKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("none");
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.ready;
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("none"));
  }, [publicKey]);

  async function change(on: boolean) {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (!on) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) { await unsubscribeAction(sub.endpoint); await sub.unsubscribe(); }
        return setState("off");
      }
      if ((await Notification.requestPermission()) !== "granted") return setState(Notification.permission === "denied" ? "blocked" : "off");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey!) });
      const k = sub.toJSON().keys!;
      const r = await subscribeAction({ endpoint: sub.endpoint, p256dh: k.p256dh, auth: k.auth });
      if (!r.ok) { await sub.unsubscribe(); toast.error(r.error); return setState("off"); }
      setState("on");
      toast.success("You will get a message when an order changes.");
    } catch { toast.error("Notifications could not be changed. Try again."); } finally { setBusy(false); }
  }
  const text = { checking: "Checking this device", none: publicKey ? "This browser cannot show notifications. On iPhone, add the site to the home screen first." : "Phone notifications are not set up on this server. You still see them inside the app.", off: "Get a message on this device when an order changes.", on: "This device gets a message when an order changes.", blocked: "You blocked notifications for this site. Allow them in the browser's site settings." }[state];
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div><p className="font-medium">Notifications on this device</p><p className="text-[0.95rem] text-ink-2">{text}</p></div>
      {(state === "on" || state === "off") && <Switch label="Notifications on this device" checked={state === "on"} disabled={busy} onChange={change} />}
    </div>
  );
}
