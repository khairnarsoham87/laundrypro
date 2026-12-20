"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { changePasswordAction, demoAction, loginAction, registerAction, setupAction } from "@/actions/auth";
import type { Role } from "@/db/schema";
import type { Result } from "@/lib/result";
import { Field, Spinner, useAct, type FieldSpec } from "./forms";
import { Button } from "./ui";

function AuthForm({ fields, submit, action, next, start = {} }: { fields: FieldSpec[]; submit: string; action: (v: never) => Promise<Result<{ to: string } | void>>; next?: string; start?: Record<string, string> }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, start[f.name] ?? ""])));
  const { act, busy, error } = useAct();
  const router = useRouter();
  const go = (e: FormEvent) => {
    e.preventDefault();
    act(() => action(v as never), { quiet: true, done: (d) => { const to = (d as { to: string } | undefined)?.to ?? "/"; router.replace(next && to !== "/password" ? next : to); } });
  };
  return (
    <form onSubmit={go} noValidate className="flex flex-col gap-4">
      {fields.map((f) => <Field key={f.name} spec={f} value={v[f.name]} onChange={(x) => setV((o) => ({ ...o, [f.name]: String(x) }))} />)}
      {error && <p role="alert" className="rounded-xl bg-red-soft px-4 py-3 font-medium text-red">{error}</p>}
      <Button type="submit" disabled={busy} className="w-full">{busy && <Spinner />}{submit}</Button>
    </form>
  );
}
const phone: FieldSpec = { name: "phone", label: "Mobile number", type: "tel", autoComplete: "tel" };

export const LoginForm = ({ next }: { next?: string }) => (
  <AuthForm action={loginAction} submit="Log in" next={next} fields={[phone, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} />
);
export const RegisterForm = ({ next, referral }: { next?: string; referral?: string }) => (
  <AuthForm action={registerAction} submit="Create account" next={next} start={{ referral: referral ?? "" }} fields={[
    { name: "name", label: "Full name", autoComplete: "name" }, phone, { name: "email", label: "Email", type: "email", optional: true, autoComplete: "email" },
    { name: "password", label: "Password", type: "password", hint: "At least 8 characters", autoComplete: "new-password" }, { name: "referral", label: "Friend's code", optional: true },
  ]} />
);
export const SetupForm = ({ needCode }: { needCode: boolean }) => (
  <AuthForm action={setupAction} submit="Create owner account" fields={[
    { name: "name", label: "Your full name", autoComplete: "name" }, phone, { name: "password", label: "Password", type: "password", hint: "At least 8 characters", autoComplete: "new-password" },
    ...(needCode ? [{ name: "code", label: "Setup code", hint: "The SETUP_CODE value you set on the server" } satisfies FieldSpec] : []),
  ]} />
);
export const PasswordForm = ({ done = "/" }: { done?: string }) => (
  <AuthForm action={changePasswordAction} submit="Save new password" next={done} fields={[
    { name: "current", label: "Current password", type: "password", autoComplete: "current-password" }, { name: "next", label: "New password", type: "password", hint: "At least 8 characters", autoComplete: "new-password" },
  ]} />
);

export function DemoButtons({ dark }: { dark?: boolean }) {
  const { act, busy } = useAct();
  const router = useRouter();
  const [which, setWhich] = useState<Role | null>(null);
  const list: [Role, string][] = [["customer", "Customer"], ["owner", "Owner"], ["delivery", "Delivery Boy"]];
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Open the demo">
      {list.map(([role, label]) => (
        <Button key={role} look={dark ? "white" : "soft"} disabled={busy} className="px-2!" onClick={() => { setWhich(role); act(() => demoAction(role), { done: (d) => router.push(d.to) }); }}>
          {busy && which === role && <Spinner />}{label}
        </Button>
      ))}
    </div>
  );
}
