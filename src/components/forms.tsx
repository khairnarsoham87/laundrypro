"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import type { Result } from "@/lib/result";
import { Button, inputClass, type Look } from "./ui";

/** Runs a server action, shows its message, and refreshes the page data. */
export function useAct() {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  function act<T>(call: () => Promise<Result<T>>, o: { success?: string | ((d: T) => string); done?: (d: T) => void; quiet?: boolean } = {}) {
    setError(null);
    start(async () => {
      let r: Result<T>;
      try { r = await call(); } catch { r = { ok: false, error: "No connection to the server. Check your internet and try again." }; }
      if (!r.ok) {
        setError(r.error);
        if (!o.quiet) toast.error(r.error);
        return;
      }
      if (o.success) toast.success(typeof o.success === "function" ? o.success(r.data) : o.success);
      o.done?.(r.data);
      router.refresh();
    });
  }
  return { act, busy, error, setError };
}

export const Spinner = () => <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}
      className={`glass m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-3xl border border-line p-0 shadow-lift ${wide ? "max-w-2xl" : "max-w-md"}`}>
      {open && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={id} className="wide text-xl">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 grid size-10 shrink-0 place-items-center rounded-xl text-2xl leading-none text-ink-2 hover:bg-steam">×</button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A button for one action. `confirm` asks first. `ask` also collects a short reason and sends it. */
export function ActionButton({ action, children, look, className, success, confirm, ask, disabled, go }: {
  action: (text: string) => Promise<Result<unknown>>; children: ReactNode; look?: Look; className?: string; success?: string; disabled?: boolean; go?: string;
  confirm?: { title: string; body: string; yes: string; danger?: boolean }; ask?: { label: string; optional?: boolean; options?: string[] };
}) {
  const { act, busy, error, setError } = useAct();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const router = useRouter();
  const id = useId();
  const run = () => act(() => action(text), { success, quiet: open, done: () => { setOpen(false); setText(""); if (go) router.push(go); } });
  return (
    <>
      <Button look={look} className={className} disabled={disabled || (busy && !open)} aria-busy={busy} onClick={() => { if (confirm) { setError(null); setOpen(true); } else run(); }}>
        {busy && !open && <Spinner />}{children}
      </Button>
      {confirm && (
        <Modal open={open} onClose={() => !busy && setOpen(false)} title={confirm.title}>
          <p className="text-ink-2">{confirm.body}</p>
          {ask && (
            <div className="mt-4">
              <label htmlFor={id} className="mb-1 block font-medium">{ask.label}{ask.optional && <span className="font-normal text-ink-2"> (optional)</span>}</label>
              {ask.options && <div className="mb-2 flex flex-wrap gap-2">{ask.options.map((o) => <button key={o} type="button" onClick={() => setText(o)} aria-pressed={text === o} className="min-h-9 rounded-lg border border-line-strong px-3 text-[0.95rem] aria-pressed:border-neel aria-pressed:bg-neel aria-pressed:text-on-neel">{o}</button>)}</div>}
              <input id={id} className={inputClass} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} />
            </div>
          )}
          {error && <p role="alert" className="mt-3 font-medium text-red">{error}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button look="soft" onClick={() => setOpen(false)} disabled={busy}>Keep as it is</Button>
            <Button look={confirm.danger ? "danger" : "primary"} onClick={run} disabled={busy || (!!ask && !ask.optional && text.trim().length < 3)}>{busy && <Spinner />}{confirm.yes}</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

export type FieldSpec = {
  name: string; label: string; hint?: string; half?: boolean; optional?: boolean; placeholder?: string; autoComplete?: string;
  /** money becomes paise, kg becomes grams, int becomes a number. An empty optional number becomes null. */
  type?: "text" | "tel" | "email" | "password" | "textarea" | "money" | "kg" | "int" | "date" | "select" | "switch";
  options?: { value: string; label: string }[];
  /** Show only when another field has this value. */
  when?: [string, string | boolean];
};
export type FormValues = Record<string, string | number | boolean | null | undefined>;

const toInput = (f: FieldSpec, v: FormValues[string]) =>
  f.type === "switch" ? !!v : v === null || v === undefined ? "" : f.type === "money" ? String(Number(v) / 100) : f.type === "kg" ? String(Number(v) / 1000) : String(v);

function fromInput(f: FieldSpec, v: string | boolean) {
  if (typeof v === "boolean") return v;
  if (f.type === "money" || f.type === "kg" || f.type === "int") {
    if (v.trim() === "") return f.optional ? null : undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return f.type === "money" ? Math.round(n * 100) : f.type === "kg" ? Math.round(n * 1000) : Math.round(n);
  }
  return v;
}

export function Field({ spec, value, onChange, invalid }: { spec: FieldSpec; value: string | boolean; onChange: (v: string | boolean) => void; invalid?: boolean }) {
  const id = useId();
  const hint = spec.hint ? `${id}-h` : undefined;
  const common = { id, "aria-describedby": hint, "aria-invalid": invalid || undefined, placeholder: spec.placeholder, className: inputClass };
  if (spec.type === "switch") {
    return (
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-1">
        <span><span className="font-medium">{spec.label}</span>{spec.hint && <span className="block text-[0.95rem] text-ink-2">{spec.hint}</span>}</span>
        <Switch checked={!!value} onChange={onChange} />
      </label>
    );
  }
  const number = spec.type === "money" || spec.type === "kg" || spec.type === "int";
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{spec.label}{spec.optional && <span className="font-normal text-ink-2"> (optional)</span>}</label>
      {spec.type === "textarea" ? <textarea {...common} rows={3} value={String(value)} onChange={(e) => onChange(e.target.value)} />
        : spec.type === "select" ? <select {...common} value={String(value)} onChange={(e) => onChange(e.target.value)}>{spec.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          : (
            <div className="relative">
              {spec.type === "money" && <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-2">₹</span>}
              <input {...common} className={`${inputClass} ${spec.type === "money" ? "pl-7" : ""} ${spec.type === "kg" ? "pr-10" : ""}`} value={String(value)} onChange={(e) => onChange(e.target.value)}
                type={number ? "number" : (spec.type ?? "text")} inputMode={number ? "decimal" : undefined} step={number ? "any" : undefined} min={number ? 0 : undefined} autoComplete={spec.autoComplete ?? "off"} />
              {spec.type === "kg" && <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2">kg</span>}
            </div>
          )}
      {spec.hint && <p id={hint} className="mt-1 text-[0.95rem] text-ink-2">{spec.hint}</p>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0" />
      <span className="h-7 w-12 rounded-full bg-line-strong transition-colors peer-checked:bg-neel peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neel-text peer-disabled:opacity-50" />
      <span className="pointer-events-none absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-cloth peer-checked:translate-x-5" />
    </span>
  );
}

export function SpecForm({ fields, values = {}, hidden, action, submit, success, done, children }: {
  fields: FieldSpec[]; values?: FormValues; hidden?: FormValues; action: (v: never) => Promise<Result<unknown>>; submit: string; success?: string; done?: () => void; children?: ReactNode;
}) {
  const [v, setV] = useState<Record<string, string | boolean>>(() => Object.fromEntries(fields.map((f) => [f.name, toInput(f, values[f.name])])));
  const { act, busy, error } = useAct();
  const shown = fields.filter((f) => !f.when || v[f.when[0]] === f.when[1]);
  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault();
      const data = { ...hidden, ...Object.fromEntries(fields.map((f) => [f.name, shown.includes(f) ? fromInput(f, v[f.name]) : fromInput({ ...f, optional: true }, "")])) };
      act(() => action(data as never), { success, done, quiet: true });
    }}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {shown.map((f) => <div key={f.name} className={f.half ? "" : "sm:col-span-2"}><Field spec={f} value={v[f.name]} onChange={(x) => setV((old) => ({ ...old, [f.name]: x }))} /></div>)}
      </div>
      {children}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-soft px-4 py-3 font-medium text-red">{error}</p>}
      <Button type="submit" disabled={busy} className="mt-5 w-full sm:w-auto">{busy && <Spinner />}{submit}</Button>
    </form>
  );
}

/** A button that opens a form. Most "add" and "change" screens of the owner panel are this. */
export function FormDialog({ button, look, className, title, wide, ...form }: { button: ReactNode; look?: Look; className?: string; title: string; wide?: boolean } & Omit<Parameters<typeof SpecForm>[0], "done">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button look={look} className={className} onClick={() => setOpen(true)}>{button}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} wide={wide}><SpecForm {...form} done={() => setOpen(false)} /></Modal>
    </>
  );
}

export function ToggleAction({ on, action, label }: { on: boolean; action: (on: boolean) => Promise<Result<unknown>>; label: string }) {
  const { act, busy } = useAct();
  return <Switch checked={on} disabled={busy} label={label} onChange={(v) => act(() => action(v))} />;
}

export function StarInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{label}</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} ${n === 1 ? "star" : "stars"}`} aria-pressed={value === n} onClick={() => onChange(n)} className="grid size-11 place-items-center rounded-lg text-stitch transition-transform hover:bg-steam active:scale-90">
            <svg viewBox="0 0 20 20" className="size-8" aria-hidden="true"><path d="M10 1.800l2.500 5.200 5.700.8-4.100 4 1 5.700L10 14.800l-5.100 2.700 1-5.700-4.100-4 5.700-.8z" fill={value >= n ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.200" /></svg>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Makes a photo small before it is sent, so it works on a slow mobile connection. */
async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1280 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72);
  } finally { URL.revokeObjectURL(url); }
}
export function PhotoInput({ photos, onChange, max = 4, label, camera }: { photos: string[]; onChange: (p: string[]) => void; max?: number; label: string; camera?: boolean }) {
  const id = useId();
  return (
    <div>
      <p className="mb-2 font-medium" id={id}>{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={id}>
        {photos.map((p, i) => (
          <div key={i} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- a photo still on this phone, not a file on the site */}
            <img src={p} alt={`Photo ${i + 1}`} className="size-20 rounded-xl border border-line object-cover" />
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(photos.filter((_, x) => x !== i))} className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-ink text-linen">×</button>
          </div>
        ))}
        {photos.length < max && (
          <label className="grid size-20 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line-strong text-center text-sm text-ink-2 focus-within:outline-3 focus-within:outline-neel-text hover:bg-steam">
            Add photo
            <input type="file" accept="image/*" capture={camera ? "environment" : undefined} className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try { onChange([...photos, await shrink(f)]); } catch { toast.error("That file could not be opened as a photo."); }
            }} />
          </label>
        )}
      </div>
    </div>
  );
}
