import type { Customer } from "@prisma/client";
import { saveCustomer } from "@/app/admin/actions";

export function CustomerForm({ c }: { c?: Customer }) {
  return (
    <form action={saveCustomer} className="grid gap-3 sm:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div><label className="label">Name</label><input name="name" defaultValue={c?.name} required className="input" /></div>
      <div><label className="label">Phone</label><input name="phone" defaultValue={c?.phone ?? ""} className="input" /></div>
      <div><label className="label">Email</label><input name="email" type="email" defaultValue={c?.email ?? ""} className="input" /></div>
      <div><label className="label">How they found us</label><input name="source" defaultValue={c?.source ?? ""} className="input" placeholder="Instagram, referral, Google…" /></div>
      <div className="sm:col-span-2"><label className="label">Address</label><input name="address" defaultValue={c?.address ?? ""} className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Notes</label><textarea name="notes" defaultValue={c?.notes ?? ""} rows={2} className="input" /></div>
      {!c && <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2"><input type="checkbox" name="smsConsent" className="h-4 w-4" /> Customer agreed to get appointment texts</label>}
      <div className="sm:col-span-2"><button className="btn-primary">Save customer</button></div>
    </form>
  );
}
