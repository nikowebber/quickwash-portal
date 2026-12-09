import type { Customer } from "@prisma/client";
import { AddressInput } from "./AddressInput";
import { saveCustomer } from "@/app/admin/actions";

export function CustomerForm({ c }: { c?: Customer }) {
  return (
    <form action={saveCustomer} className="grid gap-3 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div><label className="label">Name</label><input name="name" defaultValue={c?.name} required className="input" /></div>
      <div><label className="label">Phone</label><input name="phone" defaultValue={c?.phone ?? ""} className="input" /></div>
      <div><label className="label">Email</label><input name="email" type="email" defaultValue={c?.email ?? ""} className="input" /></div>
      <div><label className="label">How they found us</label><input name="source" defaultValue={c?.source ?? ""} className="input" placeholder="Instagram, referral, Google…" /></div>
      <div className="sm:col-span-2"><label className="label">Address</label><AddressInput name="address" defaultValue={c?.address ?? ""} /></div>
      <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" defaultValue={c?.notes ?? ""} rows={2} className="input" /></div>
      <div className="sm:col-span-2"><button className="btn-primary">Save customer</button></div>
    </form>
  );
}
