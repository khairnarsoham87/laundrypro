import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readAllAction } from "@/actions/auth";
import { PushSwitch } from "@/components/device";
import { ActionButton } from "@/components/forms";
import { Empty, PageHead, Panel } from "@/components/ui";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { fmtStamp } from "@/lib/dates";
import { currentUser } from "@/lib/session";
import { pushKey } from "@/server/push";

export default async function Notifications() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me/notifications");
  const list = await (await getDb()).select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.id)).limit(60);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="Notifications">{list.some((n) => !n.readAt) && <ActionButton look="soft" action={readAllAction}>Mark all as read</ActionButton>}</PageHead>
      <Panel className="mb-5"><PushSwitch publicKey={pushKey()} /></Panel>
      <Panel>
        {list.length ? (
          <ul className="divide-y divide-line">
            {list.map((n) => (
              <li key={n.id}>
                <Link href={n.url} className="flex gap-3 rounded-xl px-2 py-3 hover:bg-steam">
                  <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${n.readAt ? "bg-line" : "bg-stitch"}`} />
                  <span className="min-w-0 grow"><span className={n.readAt ? "" : "font-semibold"}>{n.title}{!n.readAt && <span className="sr-only">, new</span>}</span><span className="block text-ink-2">{n.body}</span></span>
                  <time className="num narrow shrink-0 text-ink-2">{fmtStamp(n.createdAt)}</time>
                </Link>
              </li>
            ))}
          </ul>
        ) : <Empty icon="tag" title="Nothing yet"><p>News about your orders appears here.</p></Empty>}
      </Panel>
    </div>
  );
}
