import { redirect } from "next/navigation";
import { logoutAction, profileAction } from "@/actions/auth";
import { PasswordForm } from "@/components/auth-forms";
import { PushSwitch } from "@/components/device";
import { SpecForm } from "@/components/forms";
import { Button, Note, PageHead, Panel } from "@/components/ui";
import { currentUser, HOME } from "@/lib/session";
import { pushKey } from "@/server/push";

const ROLE = { owner: "Owner", customer: "Customer", delivery: "Delivery staff" };
export default async function Me() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me");
  if (user.mustChangePassword) redirect("/password");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="My account"><form action={logoutAction}><Button type="submit" look="line">Log out</Button></form></PageHead>
      <div className="grid grid-cols-1 gap-5">
        <Panel title="Profile">
          <p className="num mb-4 text-ink-2">{ROLE[user.role]}, {user.phone}. The mobile number is your login and stays the same.</p>
          <SpecForm action={profileAction} submit="Save profile" success="Profile saved" values={{ name: user.name, email: user.email }} fields={[{ name: "name", label: "Full name", half: true, autoComplete: "name" }, { name: "email", label: "Email", type: "email", half: true, optional: true, autoComplete: "email" }]} />
        </Panel>
        <Panel title="Notifications"><PushSwitch publicKey={pushKey()} /></Panel>
        <Panel title="Change password">{user.demo ? <Note>Sample accounts have no password, so there is nothing to change here.</Note> : <PasswordForm done={HOME[user.role]} />}</Panel>
      </div>
    </div>
  );
}
