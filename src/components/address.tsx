"use client";

import { useState } from "react";
import { saveAddressAction } from "@/actions/customer";
import { Field, Modal, Spinner, Switch, useAct, type FieldSpec } from "./forms";
import { Button, type Look } from "./ui";

export type AddressRow = { id: number; label: string; line1: string; landmark: string; city: string; pincode: string; lat: string | null; lng: string | null; isDefault: boolean };

const FIELDS: FieldSpec[] = [
  { name: "label", label: "Name", placeholder: "Home or Office", half: true }, { name: "pincode", label: "Pincode", type: "tel", half: true, autoComplete: "postal-code" },
  { name: "line1", label: "Flat, building and street", autoComplete: "street-address" }, { name: "landmark", label: "Landmark", optional: true, half: true }, { name: "city", label: "City", half: true, autoComplete: "address-level2" },
];

export function AddressForm({ row, done }: { row?: AddressRow; done: (id: number) => void }) {
  const [v, setV] = useState({ label: row?.label ?? "Home", line1: row?.line1 ?? "", landmark: row?.landmark ?? "", city: row?.city ?? "", pincode: row?.pincode ?? "" });
  const [pin, setPin] = useState(row?.lat && row.lng ? { lat: row.lat, lng: row.lng } : null);
  const [isDefault, setDefault] = useState(row?.isDefault ?? false);
  const [finding, setFinding] = useState(false);
  const [gps, setGps] = useState("");
  const { act, busy, error } = useAct();
  const find = () => {
    if (!navigator.geolocation) return setGps("This device cannot share its location.");
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPin({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }); setGps(""); setFinding(false); },
      () => { setGps("The location was not shared. You can still save the address."); setFinding(false); }, { enableHighAccuracy: true, timeout: 15_000 });
  };
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); act(() => saveAddressAction({ id: row?.id, ...v, isDefault, lat: pin?.lat ?? null, lng: pin?.lng ?? null }), { success: "Address saved", quiet: true, done }); }}>
      <div className="grid gap-4 sm:grid-cols-2">{FIELDS.map((f) => <div key={f.name} className={f.half ? "" : "sm:col-span-2"}><Field spec={f} value={v[f.name as keyof typeof v]} onChange={(x) => setV((o) => ({ ...o, [f.name]: String(x) }))} /></div>)}</div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button look="soft" onClick={find} disabled={finding}>{finding && <Spinner />}{pin ? "Update the map point" : "Use my current location"}</Button>
        <span className="text-ink-2" aria-live="polite">{gps || (pin ? "Map point saved for the delivery person." : "Helps the delivery person find your door.")}</span>
      </div>
      <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between gap-4"><span className="font-medium">Use this address first</span><Switch checked={isDefault} onChange={setDefault} /></label>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-soft px-4 py-3 font-medium text-red">{error}</p>}
      <Button type="submit" className="mt-4" disabled={busy}>{busy && <Spinner />}Save address</Button>
    </form>
  );
}
export function AddressDialog({ row, children, look }: { row?: AddressRow; children: string; look?: Look }) {
  const [open, setOpen] = useState(false);
  return <><Button look={look} onClick={() => setOpen(true)}>{children}</Button><Modal open={open} onClose={() => setOpen(false)} title={row ? "Change address" : "Add an address"} wide><AddressForm row={row} done={() => setOpen(false)} /></Modal></>;
}
