"use client";

import { useState } from "react";
import { saveSettingsAction } from "@/actions/owner";
import { slotLabel } from "@/lib/dates";
import { Spinner, useAct } from "./forms";
import { Button, inputClass } from "./ui";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const HOURS = Array.from({ length: 19 }, (_, i) => i + 5);
const two = (n: number) => String(n).padStart(2, "0");
const name = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

export function HoursForm({ slots: first, closedDays }: { slots: string[]; closedDays: number[] }) {
  const [slots, setSlots] = useState(first);
  const [closed, setClosed] = useState(closedDays);
  const [from, setFrom] = useState(8);
  const [to, setTo] = useState(11);
  const { act, busy, error } = useAct();
  const next = `${two(from)}-${two(to)}`;
  return (
    <div>
      <p className="mb-2 font-medium">Pickup and delivery times</p>
      <ul className="mb-3 flex flex-wrap gap-2">
        {slots.map((s) => <li key={s} className="flex items-center rounded-xl bg-steam pl-3">{slotLabel(s)}<button type="button" aria-label={`Remove ${slotLabel(s)}`} className="grid size-11 place-items-center text-xl leading-none hover:text-red" onClick={() => setSlots(slots.filter((x) => x !== s))}>×</button></li>)}
        {!slots.length && <li className="text-red">Add at least one time.</li>}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <label><span className="mb-1 block text-[0.95rem] text-ink-2">From</span><select className={inputClass} value={from} onChange={(e) => setFrom(Number(e.target.value))}>{HOURS.map((h) => <option key={h} value={h}>{name(h)}</option>)}</select></label>
        <label><span className="mb-1 block text-[0.95rem] text-ink-2">To</span><select className={inputClass} value={to} onChange={(e) => setTo(Number(e.target.value))}>{HOURS.map((h) => <option key={h} value={h}>{name(h)}</option>)}</select></label>
        <Button look="soft" disabled={to <= from || slots.includes(next)} onClick={() => setSlots([...slots, next].sort())}>Add time</Button>
      </div>
      <fieldset className="mt-5"><legend className="mb-2 font-medium">Closed on</legend>
        <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} type="button" aria-pressed={closed.includes(i)} onClick={() => setClosed(closed.includes(i) ? closed.filter((x) => x !== i) : [...closed, i].sort())} className="min-h-11 rounded-xl border border-line-strong px-3 aria-pressed:border-neel aria-pressed:bg-neel aria-pressed:text-on-neel">{d}</button>)}</div>
      </fieldset>
      {error && <p role="alert" className="mt-4 font-medium text-red">{error}</p>}
      <Button className="mt-5" disabled={busy || !slots.length} onClick={() => act(() => saveSettingsAction({ slots, closedDays: closed }), { success: "Hours saved", quiet: true })}>{busy && <Spinner />}Save hours</Button>
    </div>
  );
}
