import { removeAddressAction } from "@/actions/customer";
import { AddressDialog } from "@/components/address";
import { ActionButton } from "@/components/forms";
import { Badge, Empty, PageHead } from "@/components/ui";
import { page } from "@/lib/session";
import { myAddresses } from "@/server/read";

export default async function Addresses() {
  const { user, db } = await page("customer", "/app/addresses");
  const list = await myAddresses(db, user.id);
  return (
    <>
      <PageHead title="Addresses"><AddressDialog>Add an address</AddressDialog></PageHead>
      {list.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((a) => (
            <li key={a.id} className="sheet p-5">
              <div className="mb-1 flex items-center gap-2"><h2 className="text-lg">{a.label}</h2>{a.isDefault && <Badge>Used first</Badge>}</div>
              <p>{a.line1}</p><p className="text-ink-2">{a.landmark && `${a.landmark}, `}{a.city} {a.pincode}</p>
              <div className="mt-4 flex gap-2">
                <AddressDialog look="soft" row={a}>Change</AddressDialog>
                <ActionButton look="ghost" action={removeAddressAction.bind(null, a.id)} success="Address removed" confirm={{ title: `Remove ${a.label}?`, body: "Past orders keep this address.", yes: "Remove", danger: true }}>Remove</ActionButton>
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty icon="door" title="No addresses yet"><p>Add one now, or while you book.</p></Empty>}
    </>
  );
}
